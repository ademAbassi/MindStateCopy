#################################
# VPC (module)
#################################
module "vpc" {
  source  = "terraform-aws-modules/vpc/aws"
  version = "5.1.1"

  name = "mindstate-vpc"
  cidr = "10.0.0.0/16"

  azs             = ["us-east-1a", "us-east-1b"]
  public_subnets  = ["10.0.1.0/24", "10.0.2.0/24"]
  private_subnets = ["10.0.3.0/24", "10.0.4.0/24"]

  enable_nat_gateway = true # keep for now; you can disable later if you rely only on endpoints
  single_nat_gateway = true

  enable_dns_hostnames = true
  enable_dns_support   = true

  tags = {
    Name        = "mindstate-vpc"
    Environment = "prod"
  }
}

#################################
# VPC Interface Endpoints (SSM, etc.)
#################################
resource "aws_security_group" "vpce" {
  name   = "vpce-sg"
  vpc_id = module.vpc.vpc_id

  ingress {
    from_port   = 443
    to_port     = 443
    protocol    = "tcp"
    cidr_blocks = [module.vpc.vpc_cidr_block]
  }
  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }
  tags = { Name = "vpce-sg" }
}

locals {
  vpce_services = [
    "com.amazonaws.${var.region}.ssm",
    "com.amazonaws.${var.region}.ssmmessages",
    "com.amazonaws.${var.region}.ec2messages",
    "com.amazonaws.${var.region}.logs",
    "com.amazonaws.${var.region}.ecr.api",
    "com.amazonaws.${var.region}.ecr.dkr",
    "com.amazonaws.${var.region}.sts"
  ]
}

resource "aws_vpc_endpoint" "interface" {
  for_each            = toset(local.vpce_services)
  vpc_id              = module.vpc.vpc_id
  service_name        = each.value
  vpc_endpoint_type   = "Interface"
  subnet_ids          = module.vpc.private_subnets # place in private subnets
  private_dns_enabled = true
  security_group_ids  = [aws_security_group.vpce.id]

  tags = { Name = "vpce-${replace(each.value, "com.amazonaws.${var.region}.", "")}" }
}

# Optional (free) S3 gateway endpoint:
# resource "aws_vpc_endpoint" "s3_gateway" {
#   vpc_id            = module.vpc.vpc_id
#   service_name      = "com.amazonaws.${var.region}.s3"
#   vpc_endpoint_type = "Gateway"
#   route_table_ids   = module.vpc.private_route_table_ids
# }

#################################
# Bastion (private EC2 via SSM)
#################################
resource "aws_security_group" "bastion" {
  name   = "bastion-sg"
  vpc_id = module.vpc.vpc_id

  # No inbound needed with SSM
  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }
  tags = { Name = "bastion-sg" }
}

data "aws_ami" "al2023" {
  most_recent = true
  owners      = ["137112412989"]

  filter {
    name   = "name"
    values = ["al2023-ami-*-kernel-6.1-x86_64"]
  }
}



data "aws_iam_policy_document" "bastion_trust" {
  statement {
    actions = ["sts:AssumeRole"]
    principals {
      type        = "Service"
      identifiers = ["ec2.amazonaws.com"]
    }
  }
}


resource "aws_iam_role" "bastion" {
  name_prefix        = "bastion-ssm-role-"
  assume_role_policy = data.aws_iam_policy_document.bastion_trust.json
}

resource "aws_iam_instance_profile" "bastion" {
  name_prefix = "bastion-ssm-profile-"
  role        = aws_iam_role.bastion.name
}


resource "aws_iam_role_policy_attachment" "ssm_core" {
  role       = aws_iam_role.bastion.name
  policy_arn = "arn:aws:iam::aws:policy/AmazonSSMManagedInstanceCore"
}

resource "aws_iam_role_policy" "eks_describe" {
  name = "bastion-eks-describe"
  role = aws_iam_role.bastion.id
  policy = jsonencode({
    Version = "2012-10-17",
    Statement = [{
      Effect   = "Allow",
      Action   = ["eks:DescribeCluster"],
      Resource = "*"
    }]
  })
}



#################################
# Bastion (private EC2 via SSM) - FIXED & PERFECT
#################################
resource "aws_instance" "bastion" {
  ami                         = data.aws_ami.al2023.id
  instance_type               = "t3.small"
  subnet_id                   = module.vpc.private_subnets[0]
  iam_instance_profile        = aws_iam_instance_profile.bastion.name
  vpc_security_group_ids      = [aws_security_group.bastion.id]
  associate_public_ip_address = false

  user_data = <<-EOF
    #!/bin/bash
    set -euo pipefail

    echo "Bastion bootstrap started at $(date)"

    # Install essentials
    dnf install -y unzip jq curl git -q

    # Install kubectl
    curl -LO https://s3.us-west-2.amazonaws.com/amazon-eks/1.29.0/2024-05-31/bin/linux/amd64/kubectl
    install -m 0755 kubectl /usr/local/bin/kubectl
    rm -f kubectl

    # FORCE ENABLE SSM AGENT - THIS IS THE MAGIC
    echo "Installing and activating amazon-ssm-agent..."
    dnf install -y amazon-ssm-agent --allowerasing
    systemctl enable amazon-ssm-agent
    systemctl start amazon-ssm-agent
    systemctl status amazon-ssm-agent --no-pager

    echo "SSM Agent is ONLINE and ready!" > /var/log/ssm-ready.log
    echo "Bastion fully bootstrapped at $(date)" >> /var/log/ssm-ready.log
  EOF

  tags = {
    Name        = "bastion-ssm"
    Environment = "prod"
    Purpose     = "gitops-helm-deploy"
  }

  lifecycle {
    create_before_destroy = true
  }
}

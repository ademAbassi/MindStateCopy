#################################
# EKS (module)
#################################
module "eks" {
  source  = "terraform-aws-modules/eks/aws"
  version = "20.8.5"

  cluster_name = "mindstate"
  # cluster_version = "1.33" # optional; ensure supported in your region, or omit to use default

  vpc_id     = module.vpc.vpc_id
  subnet_ids = module.vpc.private_subnets

  create_cloudwatch_log_group = true
  enable_irsa                 = true

  eks_managed_node_groups = {
    default = {
      desired_size   = 2
      max_size       = 2
      min_size       = 2
      instance_types = ["t3.small"]
      subnet_ids     = module.vpc.private_subnets

      tags = { Name = "mindstate-node", Environment = "prod" }
    }
  }

  # Private API (recommended)
  cluster_endpoint_public_access  = false
  cluster_endpoint_private_access = true

  access_entries = {
    teamdevops = {
      principal_arn     = "arn:aws:iam::181286537595:role/teamDevops"
      kubernetes_groups = ["cluster-admins"]
      access_policies = {
        admin = {
          policy_arn   = "arn:aws:eks::aws:cluster-access-policy/AmazonEKSClusterAdminPolicy"
          access_scope = { type = "cluster" }
        }
      }
    }
  }

  tags = { Name = "mindstate-eks", Environment = "prod" }
}
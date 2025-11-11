#################################
# Outputs
#################################

output "bastion_id" {
  description = "EC2 Bastion instance ID"
  value       = aws_instance.bastion.id
}

output "eks_cluster_name" {
  description = "EKS Cluster name"
  value       = module.eks.cluster_name
}

output "vpc_id" {
  description = "VPC ID"
  value       = module.vpc.vpc_id
}

output "bastion_role_name" {
  value = aws_iam_role.bastion.name
}

output "bastion_profile_name" {
  value = aws_iam_instance_profile.bastion.name
}
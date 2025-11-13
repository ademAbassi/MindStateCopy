output "rg_name" {
  value     = azurerm_resource_group.rg.name
  description = "The resource group name"
  sensitive = true
}


output "vm_id" {
  value = azurerm_linux_virtual_machine.vm-linux.id
}
output "bastion_public_ip" {
  value = azurerm_public_ip.pip-bastion.ip_address
}

output "bastion_name" {
  value = azurerm_bastion_host.bastion.name  
}

output "aks_name" {
  value = azurerm_kubernetes_cluster.aks.name
}

output "identity_name" {
  value = azurerm_user_assigned_identity.identity-vm.name
}

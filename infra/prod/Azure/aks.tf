resource "azurerm_kubernetes_cluster" "aks" {
  name                    = "aks-mindstate"
  location                = azurerm_resource_group.rg.location
  resource_group_name     = azurerm_resource_group.rg.name
  dns_prefix              = "aks"
  kubernetes_version      = "1.31.5"
  private_cluster_enabled = true
  private_dns_zone_id     = azurerm_private_dns_zone.aks.id
  


  network_profile {
    network_plugin      = "azure"
    network_plugin_mode = "overlay"
    outbound_type       = "loadBalancer"
  }

  default_node_pool {
    name           = "systemnp"
    node_count     = 1
    vm_size        = "Standard_dc2ads_v5"
    os_sku         = "Ubuntu"
    vnet_subnet_id = azurerm_subnet.snet-aks.id
  }

  identity {
    type         = "UserAssigned"
    identity_ids = [azurerm_user_assigned_identity.aks_identity.id]
  }

  lifecycle {
    ignore_changes = [
      default_node_pool.0.upgrade_settings
    ]
  }
  depends_on = [
    azurerm_role_assignment.dns_contributor,
    azurerm_role_assignment.network_contributor,
    azurerm_private_dns_zone_virtual_network_link.vnet_link
  ]
}
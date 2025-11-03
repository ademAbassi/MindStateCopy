resource "azurerm_resource_group" "rg" {
  name     = "Mindstate-rg"
  location = var.location
}
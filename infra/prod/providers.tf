terraform {
 
  required_version = ">= 1.2.8"
 
  required_providers {
 
    azurerm = {
      source  = "hashicorp/azurerm"
      version = "= 4.28.0"
    }
  }
}
 
provider "azurerm" {
  subscription_id = "*******"
  features {}
}
 
data "azurerm_client_config" "current" {}
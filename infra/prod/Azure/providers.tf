terraform {
 
  required_version = ">= 1.2.8"
 
  required_providers {
 
    azurerm = {
      source  = "hashicorp/azurerm"
      version = "= 4.52.0"
    }
  }
}
 
provider "azurerm" {
  subscription_id = "ab7f42d8-bfd0-4b96-afb9-7b50ceb5faf9"
  features {}
}
 
data "azurerm_client_config" "current" {}
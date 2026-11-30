param ubicacion string = 'canadacentral'
param nombre string = 'sigecatdocsprod${take(uniqueString(resourceGroup().id), 8)}'

resource documentacion 'Microsoft.Storage/storageAccounts@2023-05-01' = {
  name: nombre
  location: ubicacion
  kind: 'StorageV2'
  sku: { name: 'Standard_LRS' }
  properties: {
    accessTier: 'Hot'
    supportsHttpsTrafficOnly: true
    minimumTlsVersion: 'TLS1_2'
    allowBlobPublicAccess: false
    allowSharedKeyAccess: false
  }
}

output nombreAlmacen string = documentacion.name
output idAlmacen string = documentacion.id

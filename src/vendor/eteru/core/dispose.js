// Local resources may have many references within a group. Textures belonging
// to an atlas or another owner must be marked with userData.shared = true.
// Explicit allocations may be unattached or already present in several
// roots. The caller owns the hierarchy and decides which nodes to detach.
export function releaseResources(roots,geometries=[],materials=[]){
  const resources=new Set()
  function collectGeometry(geometry){
    if(geometry&&!geometry.userData?.shared)resources.add(geometry)
  }
  function collectTexture(texture){
    if(texture?.isTexture&&!texture.userData?.shared&&!texture.isRenderTargetTexture&&!texture.renderTarget)
      resources.add(texture)
  }
  function collectMaterial(material){
    if(!material||material.userData?.shared||resources.has(material))return
    if(Array.isArray(material)){
      for(const entry of material)collectMaterial(entry)
      return
    }
    resources.add(material)
    for(const field of Object.values(material))collectTexture(field)
    for(const uniform of Object.values(material.uniforms??{})){
      const value=uniform?.value
      if(Array.isArray(value)){
        for(const entry of value)collectTexture(entry)
      }else collectTexture(value)
    }
  }
  function collect(object){
    // Three's Sprite geometry is a module singleton used across scenes.
    if(!object.isSprite)collectGeometry(object.geometry)
    if(object.isInstancedMesh)resources.add(object)
    collectMaterial(object.material)
  }
  for(const root of roots)root.traverse(collect)
  for(const geometry of geometries)collectGeometry(geometry)
  for(const material of materials)collectMaterial(material)
  for(const resource of resources)resource.dispose()
}

export function disposeTree(root){
  releaseResources([root])
  root.removeFromParent()
}

// Keep the container and its own resources mounted for a rebuilt overlay.
export function disposeChildren(root){
  releaseResources(root.children)
  root.clear()
}

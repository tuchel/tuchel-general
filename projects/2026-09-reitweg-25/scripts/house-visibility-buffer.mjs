import * as T from 'three';

// Flat opaque reference shading using the house's triangle normals and
// material colors. Both paths share one shader. Store ID+1 so a cleared
// pixel means background. No fragment primitive-index extension required.
const code=`
struct Triangle { a:vec4f,b:vec4f,c:vec4f,albedo:vec4f }
struct Vertex { @builtin(position) point:vec4f, @location(0) @interpolate(flat) id:u32 }
@group(0) @binding(0) var<storage,read> faces:array<Triangle>;
@group(0) @binding(1) var<uniform> camera:mat4x4f;
@group(0) @binding(2) var ids:texture_2d<u32>;
@vertex fn project(@builtin(vertex_index) vertex:u32)->Vertex {
 let i=vertex/3u;
 let tri=faces[i];
 let corner=vertex%3u;
 let p=select(select(tri.a,tri.b,corner==1u),tri.c,corner==2u);
 return Vertex(camera*p,i+1u);
}
fn shade(id:u32)->vec4f {
 let tri=faces[id-1u];
 let n=normalize(cross(tri.b.xyz-tri.a.xyz,tri.c.xyz-tri.a.xyz));
 let sun=normalize(vec3f(-0.4,0.7,0.6));
 let sky=mix(vec3f(0.17,0.13,0.1),vec3f(0.45,0.55,0.7),n.y*0.5+0.5);
 return vec4f(tri.albedo.rgb*(sky+vec3f(1.0,0.86,0.75)*max(dot(n,sun),0.0)),1);
}
@fragment fn forward(v:Vertex)->@location(0) vec4f {return shade(v.id);}
@fragment fn identify(v:Vertex)->@location(0) u32 {return v.id;}
@vertex fn screen(@builtin(vertex_index) i:u32)->@builtin(position) vec4f {
 return vec4f(f32(i&1u)*4.0-1.0,f32(i>>1u)*4.0-1.0,0,1);
}
@fragment fn resolve(@builtin(position) p:vec4f)->@location(0) vec4f {
 let id=textureLoad(ids,vec2i(p.xy),0).x;
 if(id==0u){return vec4f(0);}
 return shade(id);
}`;

export async function compareVisibility(device,meshes,width,height){
 const corners=g=>g.index?.count??g.attributes.position.count;
 const triangles=meshes.reduce((n,m)=>n+corners(m.geometry)/3,0);
 const data=new Float32Array(triangles*16),v=new T.Vector3();
 let offset=0;
 for(const m of meshes){
  const g=m.geometry;
  for(let i=0;i<corners(g);i+=3){
   for(let k=i;k<i+3;k++){
    v.fromBufferAttribute(g.attributes.position,g.index?g.index.getX(k):k).applyMatrix4(m.matrixWorld);
    v.toArray(data,offset);data[offset+3]=1;offset+=4;
   }
   m.material.color.toArray(data,offset);offset+=4;
  }
 }
 const resources=[];
 const texture=format=>{
  const tex=device.createTexture({format,size:[width,height],usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_SRC});
  resources.push(tex);return tex;
 };
 const buffer=(size,usage)=>{const b=device.createBuffer({size,usage});resources.push(b);return b;};
 const faces=buffer(data.byteLength,GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST);
 const pose=buffer(64,GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST);
 device.queue.writeBuffer(faces,0,data);
 const fmt='rgba8unorm',depth=texture('depth32float'),ids=texture('r32uint'),base=texture(fmt),result=texture(fmt);
 const shader=device.createShaderModule({code});
 const pipeline=async(fragment,format,fullscreen=false)=>{
  const pipe=await device.createRenderPipelineAsync({layout:'auto',vertex:{module:shader,entryPoint:fullscreen?'screen':'project'},
   fragment:{module:shader,entryPoint:fragment,targets:[{format}]},primitive:{cullMode:'back'},
   depthStencil:fullscreen?undefined:{format:'depth32float',depthWriteEnabled:true,depthCompare:'less-equal'}});
  const bindings=device.createBindGroup({layout:pipe.getBindGroupLayout(0),entries:[
   {binding:0,resource:{buffer:faces}},fullscreen?{binding:2,resource:ids.createView()}:{binding:1,resource:{buffer:pose}}]});
  return (encoder,dst)=>{
   const pass=encoder.beginRenderPass({colorAttachments:[{view:dst.createView(),clearValue:[0,0,0,0],loadOp:'clear',storeOp:'store'}],
    depthStencilAttachment:fullscreen?undefined:{view:depth.createView(),depthClearValue:1,depthLoadOp:'clear',depthStoreOp:'discard'}});
   pass.setPipeline(pipe);pass.setBindGroup(0,bindings);pass.draw(fullscreen?3:triangles*3);pass.end();
  };
 };
 const [direct,identify,resolve]=await Promise.all([pipeline('forward',fmt),pipeline('identify','r32uint'),pipeline('resolve',fmt,true)]);
 const pitch=Math.ceil(width/64)*256,size=pitch*height,copy=buffer(size*2,GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ);
 return {
  async run(camera){
   const clip=new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
   device.queue.writeBuffer(pose,0,new Float32Array(clip.elements));
   const encoder=device.createCommandEncoder();
   direct(encoder,base);identify(encoder,ids);resolve(encoder,result);
   for(const [i,image] of [base,result].entries())encoder.copyTextureToBuffer({texture:image},{buffer:copy,offset:i*size,bytesPerRow:pitch},[width,height]);
   device.queue.submit([encoder.finish()]);
   await copy.mapAsync(GPUMapMode.READ);
   const bytes=new Uint8Array(copy.getMappedRange());
   let different=0,covered=0;
   for(let y=0;y<height;y++)for(let x=0;x<width*4;x++){
    const j=y*pitch+x;
    if(bytes[j]!==bytes[j+size])different++;
    if(x%4===3&&bytes[j])covered++;
   }
   copy.unmap();
   return {different,covered,triangles};
  },
  dispose(){for(const r of resources)r.destroy();},
 };
}

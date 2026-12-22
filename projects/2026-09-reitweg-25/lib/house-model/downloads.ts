/** Runs a download again after each of these pauses (ms) when it fails: a connection that breaks off for a moment
 * otherwise leaves the scene without that picture until the page is loaded anew. */
export const RETRIES=[1000,4000,15000,45000];
export async function persistent<R>(download:()=>Promise<R>,given:()=>boolean=()=>false):Promise<R>{
 for(let i=0;;i++)try{return await download();}catch(error){
  if(i===RETRIES.length||given())throw error;
  await new Promise(done=>setTimeout(done,RETRIES[i]));
 }
}

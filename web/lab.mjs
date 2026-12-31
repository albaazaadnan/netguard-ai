import {preview} from 'vite'
import {pathToFileURL} from 'node:url'
export function startLab(port=4174){
  return preview({base:'/netguard-ai/',preview:{port,host:'127.0.0.1',strictPort:true,cors:false}})
}
if(process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url){
  const server=await startLab()
  console.log(server.resolvedUrls.local[0]+'#arena')
}

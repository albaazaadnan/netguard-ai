export function loadLab():Promise<{
  flow(index:number):Promise<{scores:number[],label:string,held:boolean}>
  family(index:number,label:string,n:number):Promise<number[][]>
}>

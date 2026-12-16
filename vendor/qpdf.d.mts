type Runtime={FS:{writeFile:(name:string,bytes:Uint8Array)=>void,readFile:(name:string)=>Uint8Array<ArrayBuffer>},callMain:(args:string[])=>number}
export default function create(options:{noInitialRun:boolean,locateFile:(s:string)=>string,print:()=>void,printErr:()=>void}):Promise<Runtime>

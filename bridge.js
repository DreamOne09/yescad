export function makeEngine(binary) {
  const core=new WebAssembly.Instance(new WebAssembly.Module(binary)).exports;
  const encoder=new TextEncoder(), decoder=new TextDecoder();
  return function draft(source){
    if (typeof source !== "string") throw new Error("Plan must be text");
    const data=encoder.encode(source);
    if(data.length>65536) throw new Error("Plan exceeds 64 KiB");
    const start=core.input();
    new Uint8Array(core.memory.buffer,start,data.length).set(data);
    const length=core.draw(data.length);
    const ptr=core.output();
    const out=decoder.decode(new Uint8Array(core.memory.buffer,ptr,length)).split("\0");
    if(out.length!==3) throw new Error(out[0]);
    return {report:JSON.parse(out[0]),svg:out[1],dxf:out[2]};
  }
}

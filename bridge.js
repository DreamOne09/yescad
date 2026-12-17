export function makeEngine(binary) {
  const core=new WebAssembly.Instance(new WebAssembly.Module(binary)).exports;
  const encoder=new TextEncoder(), decoder=new TextDecoder();
  function draft(source){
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
  draft.wireBend=core.wire_bend;
  draft.wireLength=core.wire_length;
  draft.patchDXF=(source,edits)=>{
    const bytes=encoder.encode(source);
    const instructions=encoder.encode(edits.map(({line,op,value})=>[line,op,value].join('\t')).join('\n'));
    const len=bytes.length+instructions.length;
    const ptr=core.edit_buffer(len);
    if(!ptr)throw new Error('Drawing or revision too large.');
    const view=new Uint8Array(core.memory.buffer,ptr,len);
    view.set(bytes);view.set(instructions,bytes.length);
    const size=core.edit_dxf(bytes.length);
    const result=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true})
      .decode(new Uint8Array(core.memory.buffer,core.edit_result(),Math.abs(size)));
    if(size<0)throw new Error(result);
    return result;
  };
  return draft;
}

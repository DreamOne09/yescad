import {createServer} from 'node:http';
import {randomBytes} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {draft,batch,sample,schedule,readDXF} from './engine.mjs';
import {layerOptions} from './audit.js';

// One in-memory drawing per stdio process. The browser owns acceptance.
// All revisions, including rejection, advance the token used for concurrency.
export async function openSession(initial=sample) {
  let plan=initial;
  let report=draft(plan).report;
  let pending=null,revision=1,status='ready';
  const history=[];
  const key=randomBytes(32).toString('hex');
  const html=readFileSync(new URL('docs/index.html',import.meta.url),'utf8')
    .replace("connect-src 'none'","connect-src 'self'")
    .replace('const localMode = false;', 'const localMode = true;');
  let origin;
  // Independent of the accepted .plan and its review history. The browser
  // explicitly shares a single immutable attachment and replaces it on upload.
  let attachment=null;

  function check(expected){
    if(revision!==expected)throw new Error('Revision changed. Read the workspace again.');
  }
  function snapshot(){
    return {revision,plan,pending,status,canUndo:history.length>0};
  }
  function install(next){
    const result=draft(next);
    history.push(plan);
    if(history.length>30)history.shift();
    plan=next;report=result.report;
  }
  function review({action,base,source}){
    check(base);
    if(action==='accept'||action==='discard'){
      if(!pending)throw new Error('No pending proposal');
      if(action==='accept')install(pending.plan);
      pending=null;
      status=action==='accept'?'accepted':'discarded';
    }else{
      if(pending)throw new Error('Review the proposal before editing');
      if(action==='edit'){
        install(source);
        status='edited';
      }else if(action==='undo'&&history.length){
        plan=history.pop();report=draft(plan).report;
        status='undone';
      }else throw new Error('Unsupported action');
    }
    revision++;
    return snapshot();
  }
  const server=createServer(async(req,res)=>{
    res.setHeader('Cache-Control','no-store');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('X-Frame-Options','DENY');
    res.setHeader('X-Content-Type-Options','nosniff');
    const send=(code,body)=>{
      res.writeHead(code,{'Content-Type':'application/json; charset=utf-8'});
      res.end(JSON.stringify(body));
    };
    if('http://'+req.headers.host!==origin)return send(403,{error:'Invalid host'});
    if(req.method==='GET'&&req.url==='/'){
      res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});
      return res.end(html);
    }
    if(!['/session','/dxf'].includes(req.url)||req.headers.authorization!=='Bearer '+key)return send(403,{error:'Private session'});
    if(req.method==='GET'){
      if(req.url==='/dxf'){
        const after=Number(req.headers['x-yescad-revision']??0);
        if(!Number.isSafeInteger(after)||after<0)return send(400,{error:'Invalid revision.'});
        return send(200,{id:attachment?.id,results:attachment?.results.length?attachment.results.slice(after):undefined});
      }
      if(req.headers['if-none-match']==='"'+revision+'"'){res.writeHead(304);return res.end()}
      return send(200,snapshot());
    }
    if(req.method!=='POST'||req.headers.origin!==origin||req.headers['content-type']!=='application/json')
      return send(403,{error:'Expected local review'});
    try{
      let data='';
      req.setEncoding('utf8');
      for await(const chunk of req){
        data+=chunk;
        if(data.length>(req.url==='/dxf'?8500000:400000))return send(413,{error:'Request too large'});
      }
      if(req.url==='/dxf'){
        const {text,brief,units,clear,clearanceMm=50,layerRoles=[]}=JSON.parse(data);
        if(clear){
          if(attachment?.id!==clear)return send(409,{error:'Attachment has changed.'});
          attachment=null;
          return send(200,{cleared:true});
        }
        if(typeof brief!=='string'||!brief.trim()||brief.length>3000)return send(400,{error:'Describe the edit first.'});
        layerOptions(readDXF(text,units),layerRoles);
        if(!Number.isInteger(clearanceMm)||clearanceMm<0||clearanceMm>5000)return send(400,{error:'Invalid drawing margin.'});
        attachment={id:randomBytes(16).toString('hex'),text,brief,units,clearanceMm,layerRoles,results:[]};
        return send(200,{id:attachment.id});
      }
      send(200,review(JSON.parse(data)));
    }catch(e){send(409,{error:e instanceof SyntaxError?'Invalid request':e.message})}
  });
  await new Promise((ok,fail)=>{
    server.once('error',fail);
    server.listen(0,'127.0.0.1',ok);
  });
  origin='http://127.0.0.1:'+server.address().port;
  return {
    url:origin+'/#'+key,
    attachment:()=>attachment,
    publishDXF(id,result){
      if(!attachment||attachment.id!==id)throw new Error('Read the latest DXF attachment.');
      if(result.revision!==attachment.results.length+1)throw new Error('Re-read this shared drawing.');
      attachment.results.push(result);
    },
    read(format='report'){
      const info={revision,status,pending:pending?.changes??null};
      if(format==='plan')return {...info,plan};
      if(format==='csv')return schedule(report);
      if(format==='svg'||format==='dxf')return draft(plan)[format];
      return {...info,...report};
    },
    propose(base,moves){
      check(base);
      if(pending)throw new Error('Wait for the user to review the existing proposal');
      pending=batch(plan,moves);
      revision++;
      status='awaiting browser review';
      const {changes,delta,before,after,unit}=pending;
      return {revision,status,changes,unit,before,after,delta};
    },
    close(){server.close();server.closeAllConnections()}
  };
}

import {DurableObject} from 'cloudflare:workers';
import {Hall} from './hall.mjs';

export class BilliardsHall extends DurableObject {
  constructor(ctx,env){super(ctx,env);this.hall=new Hall(ctx)}
  async fetch(request){
    const [client,server]=Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    this.hall.attach(server,request.headers.get('CF-Connecting-IP')||'local');
    return new Response(null,{status:101,webSocket:client});
  }
  webSocketMessage(ws,raw){
    if(typeof raw!=='string'||raw.length>1400){ws.close(1009);return}
    let m;try{m=JSON.parse(raw)}catch{ws.close(1007);return}
    this.hall.message(ws,m);
  }
  webSocketClose(ws){this.hall.detach(ws);try{ws.close(1000)}catch{}}
  webSocketError(ws){this.hall.detach(ws)}
  alarm(){this.hall.alarm()}
}
export default {
  async fetch(request,env){
    const url=new URL(request.url);
    if(url.pathname==='/health')return Response.json({game:'nightbreak',version:6});
    if(url.pathname!=='/v6'||request.headers.get('Upgrade')?.toLowerCase()!=='websocket')return new Response(null,{status:404});
    const origin=request.headers.get('Origin')||'';
    const local=['127.0.0.1','localhost'].includes(url.hostname)&&/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
    if(!local&&origin!=='https://cxcboss.github.io')return new Response(null,{status:403});
    return env.HALL.getByName('v6').fetch(request);
  }
};

// Development-only Vite adapter for a preinstalled Ollama model. Fixed
// loopback destination and model. This endpoint cannot download a model.
export function localArtBrief() {
  return {name:'playmint-local-art-brief',apply:'serve',configureServer(server){
    server.middlewares.use('/__local-art-brief',async(req,res)=>{
      if(req.method!=='POST'){res.writeHead(405).end();return;}
      try {
        let body='';
        for await(const part of req){body+=part;if(body.length>5000){res.writeHead(413).end();return;}}
        const {prompt}=JSON.parse(body);
        if(typeof prompt!=='string'||prompt.length>1200){res.writeHead(400).end();return;}
        const response=await fetch('http://127.0.0.1:11434/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},
          signal:AbortSignal.timeout(5000),body:JSON.stringify({model:'gemma3:4b',stream:false,format:'json',options:{temperature:0,num_predict:160},messages:[
            {role:'system',content:'Translate only exact one-word synonyms into this game-art vocabulary: space, forest, alien, spider, astronaut, knight, gem, coin, night. Preserve distinctions. Omit unsupported, ambiguous and negated terms. Return JSON {"aliases":[{"text":"exact original word","meaning":"exact vocabulary item"}]}.'},
            {role:'user',content:prompt}]})});
        if(!response.ok)throw Error('Local model unavailable');
        const result=JSON.parse((await response.json()).message.content);
        res.setHeader('Content-Type','application/json');res.end(JSON.stringify({aliases:result.aliases}));
      } catch {res.writeHead(503).end();}
    });
  }};
}

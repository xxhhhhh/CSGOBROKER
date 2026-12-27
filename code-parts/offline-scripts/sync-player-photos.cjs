const fs = require('node:fs/promises');
const path = require('node:path');
const {execFile} = require('node:child_process');
const run = require('node:util').promisify(execFile);
const {setTimeout: wait} = require('node:timers/promises');
const {createHash} = require('node:crypto');
const hash = data => createHash('sha256').update(data).digest('hex');
async function existing(file) {
  try {return await fs.readFile(file);}
  catch(e) {if(e.code==='ENOENT') return null; throw e;}
}
async function refresh(dir,slug,url,info,fetcher=fetch) {
  const src = new URL(url);
  if(src.origin!=='https://files.bo3.gg' || !/^\/uploads\/player\/\d+\/image\//.test(src.pathname)) return;
  const r=await fetcher(src,{signal:AbortSignal.timeout(12000),redirect:'error'});
  if(!r.ok || !/^image\/(webp|png|jpeg)\b/i.test(r.headers.get('content-type')) || Number(r.headers.get('content-length'))>4000000) throw Error('Invalid image response');
  const chunks=[];
  let size=0;
  for await (const chunk of r.body) {
    size+=chunk.length;
    if(size>4000000) throw Error('Image too large');
    chunks.push(chunk);
  }
  const bytes=Buffer.concat(chunks);
  const digest=hash(bytes);
  const full=path.join(dir,slug+'.webp'), crop=path.join(dir,'crop',slug+'.webp');
  const old=await existing(full), small=await existing(crop);
  if(info.photo?.hash===digest && old && small) {
    info.photo.url=url;
    return;
  }
  const tmp=await fs.mkdtemp(path.join(dir,'.portrait-'));
  try {
    await fs.writeFile(path.join(tmp,'source'),bytes);
    await run('python3',[path.join(__dirname,'player-portrait.py'),tmp],{timeout:15000});
    // Baseline the first remote photo without overwriting existing artwork.
    const changed=info.photo?.hash && info.photo.hash!==digest;
    if(changed || !old || !small) {
      if(!changed && old) {
        await fs.writeFile(path.join(tmp,'source'),old);
        await run('python3',[path.join(__dirname,'player-portrait.py'),tmp],{timeout:15000});
      }
      try {
        if(changed || !old) await fs.rename(path.join(tmp,'full.webp'),full);
        await fs.rename(path.join(tmp,'crop.webp'),crop);
      } catch(e) {
        if(old) await fs.writeFile(full,old); else await fs.rm(full,{force:true});
        throw e;
      }
      console.log('[portrait] updated',slug);
    }
    info.photo={url,hash:digest};
  } finally {await fs.rm(tmp,{recursive:true,force:true});}
}
async function syncPhotos({root,selected,get,record,safeSlug,nick,teamKey,nameCount}) {
  const dir=path.join(root,'img/skins/players');
  await fs.mkdir(path.join(dir,'crop'),{recursive:true});
  const rows=[];
  for(let page=1;page<=3;page++) {
    const data=await get('bo3/team-rankings?game=cs2&per_page=100&page='+page);
    if(!data?.teams?.length) break;
    for(const team of data.teams) for(const member of team.roster||[]) rows.push({...member,club:team.name});
    if(page>=data.total_pages) break;
  }
  const targets=[];
  for(const p of selected) {
    if(p.lockPhoto) continue;
    const info=record(p);
    const matches=rows.filter(r=>info.bo3Id ? r.id===info.bo3Id :
      nameCount(p)===1 && nick(p)===String(r.nickname).toLowerCase() &&
      p.team && teamKey(r.club)===teamKey(p.team));
    if(matches.length!==1 || !Number.isSafeInteger(matches[0].id)) continue;
    const member=matches[0];
    info.bo3Id=member.id;
    if(member.image_url) targets.push({p,info,member});
  }
  // The ranking has no social links. Rotate a few BO3 lookups for missing Twitch handles.
  const missing=targets.filter(t=>!t.p.twitch && t.member.slug)
    .sort((a,b)=>(a.info.socialCheck||0)-(b.info.socialCheck||0));
  for(const {p,info,member} of missing.slice(0,3)) {
    const profile=await get('bo3/player?game=cs2&slug='+encodeURIComponent(member.slug));
    info.socialCheck=Date.now();
    const handle=String(profile?.links?.twitch||'').match(/^(?:https?:\/\/(?:www\.)?twitch\.tv\/)?([\w]{2,30})\/?$/i);
    if(profile?.id===info.bo3Id && handle) p.twitch=handle[1];
  }
  // Poll changed URLs first. Also revisit unchanged URLs to detect replacements in place.
  const priority=t=>t.info.photo?.url!==t.member.image_url ? 0 : t.info.photoCheck||0;
  targets.sort((a,b)=>priority(a)-priority(b) || (a.info.photoCheck||0)-(b.info.photoCheck||0));
  let errors=0;
  for(const {p,info,member} of targets.slice(0,80)) {
    try {await refresh(dir,safeSlug(p.nickname),member.image_url,info);}
    catch(e) {
      console.warn('[portrait]',p.nickname,e.message.slice(0,160));
      if(++errors>=5) break;
    }
    info.photoCheck=Date.now();
    await wait(300);
  }
  console.log('[portrait] matched',targets.length,'errors',errors);
}
module.exports={syncPhotos,refresh};

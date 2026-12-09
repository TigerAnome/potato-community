(()=>{
"use strict";
const e=globalThis.ethers, pool=globalThis.POTATO_WISH?.pool;
const text=document.getElementById("wishWaterText"), banner=text?.closest(".wish-banner");
if(!text||!banner||!e||!e.isAddress(pool))return;

const nft="0x74f75f2A96Dedc215dBEA82f4e1632Fb35B18F3b";
const bsc=e.Network.from(56);
const abi=[
 "function pool() view returns(address)",
 "function totalMinted() view returns(uint256)",
 "function ownerOf(uint256) view returns(address)",
 "function wishText(uint256) view returns(string)"
];
const same=(a,b)=>a.toLowerCase()===b.toLowerCase();
const sources=["https://bsc-rpc.publicnode.com","https://bsc-dataseed.bnbchain.org"];
const providers=sources.map(url=>{
 const request=new e.FetchRequest(url);request.timeout=4500;
 const rpc=new e.JsonRpcProvider(request,bsc,{staticNetwork:bsc,batchMaxCount:1});
 return {rpc, contract:new e.Contract(nft,abi,rpc), verified:false};
});

// Keep the original text for display; analyze a normalized copy and skip
// common personal identifiers, links and wallet strings entirely.
function publicExcerpt(raw){
 if(typeof raw!=="string")return "";
 const value=raw.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u200b\u200e\u200f\u202a-\u202e\u2066-\u2069]/gu,"").replace(/\s+/gu," ").trim();
 const check=value.normalize("NFKC").replace(/[\p{Cf}]/gu,"");
 const digits=check.replace(/[\s().+\-]/gu,"");
 const contact=/[@＠]|(?:https?:|www\.|t\.me|wa\.me)|(?:^|\s)[a-z\d.-]+\.(?:com|net|org|xyz|io|cn|me|app)(?:\b|\/)|(?:电话|手机|身份证|护照|助记词|私钥|住址|银行卡|微信号|mnemonic|private key|passport|seed phrase)/iu;
 if(!value||contact.test(check)||/[0-9]{6,}/u.test(digits)||/0x[\da-f]{8,}/iu.test(digits))return "";
 return value;
}

function randomId(count){
 // Uniform over 1..count, including earlier NFTs and new mints.
 const bytes=Math.ceil(count.toString(2).length/8);
 const space=1n<<BigInt(8*bytes), limit=space-space%count;
 let sample;
 do{
  sample=0n;
  for(const byte of crypto.getRandomValues(new Uint8Array(bytes)))sample=(sample<<8n)|BigInt(byte);
 }while(sample>=limit);
 return sample%count+1n;
}

// Draw without replacement using a lazy Fisher–Yates shuffle of NFT IDs.
let remaining=0n, pending=0n, held="", last="", roundShown=0;
const swaps=new Map(), shown=new Set();

async function readChain(fn){
 for(const source of providers){
  try{
   if(!source.verified){
    if(await source.rpc.send("eth_chainId",[])!=="0x38"||!same(await source.contract.pool(),pool))continue;
    source.verified=true;
   }
   return await fn(source.contract);
  }catch{/* Try the other public BSC node. */}
 }
 throw Error("no verified BSC reader");
}
function nextId(){
 const slot=randomId(remaining);
 const id=swaps.get(slot)??slot;
 if(slot!==remaining)swaps.set(slot,swaps.get(remaining)??remaining);
 swaps.delete(remaining);
 remaining--;
 return id;
}
async function readWish(){
 try{
  if(!remaining&&!pending){
   if(held){const value=held;held="";return value;}
   remaining=await readChain(c=>c.totalMinted());
   swaps.clear();shown.clear();roundShown=0;
  }
  // Bound work per tick if many wishes cannot be shown.
  for(let i=0;i<8&&(remaining||pending)&&active();i++){
   if(!pending)pending=nextId();
   const id=pending;
   const value=await readChain(async c=>same(await c.ownerOf(id),pool)?publicExcerpt(await c.wishText(id)):"");
   if(!active())return "";
   pending=0n;
   const key=value.normalize("NFKC");
   if(!value||shown.has(key))continue;
   shown.add(key);
   if(!roundShown&&key===last){held=value;continue;}
   roundShown++;return value;
  }
  if(!remaining&&!pending&&held){const value=held;held="";return value;}
 }catch{/* Keep a pending ID for the next tick after a network failure. */}
 return "";
}

const copy=document.createElement("span");
text.append(copy);
let visible=false, reading=false, timer, clear, hide;
const active=()=>visible&&!document.hidden;
function reset(){
 clearTimeout(timer);clearTimeout(clear);clearTimeout(hide);
 text.classList.remove("is-floating");copy.textContent="";
}
function schedule(delay){
 clearTimeout(timer);
 if(active())timer=setTimeout(draw,delay);
}
async function draw(){
 if(!active()||reading)return;
 reading=true;
 try{
  const wish=await readWish();
  if(!active())return;
  if(wish){
   const where=Math.floor(Math.random()*3);
   text.classList.toggle("is-left",where===0);
   text.classList.toggle("is-right",where===2);
   last=wish.normalize("NFKC");copy.textContent=wish;
   text.classList.add("is-floating");
   hide=setTimeout(()=>text.classList.remove("is-floating"),2550);
   clear=setTimeout(()=>{copy.textContent="";},3000);
  }
 }finally{
  reading=false;
  schedule(4000+Math.random()*3500);
 }
}

if("IntersectionObserver" in globalThis){
 new IntersectionObserver(entries=>{
  visible=entries[0].isIntersecting;
  if(active())schedule(475);else reset();
 },{threshold:.25}).observe(banner);
}else{visible=true;schedule(475);}
document.addEventListener("visibilitychange",()=>{if(active())schedule(475);else reset();});
})();

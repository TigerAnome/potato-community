"use strict";
const c=globalThis.POTATO_MAINNET, $=s=>document.getElementById(s), e=globalThis.ethers, t=(zh,en)=>lang==="zh"?zh:en;
const abi=["function token() view returns(address)","function root() view returns(bytes32)","function start() view returns(uint64)","function INITIAL_TOTAL() view returns(uint256)","function DAYS() view returns(uint256)","function daySeconds() view returns(uint32)","function owner() view returns(address)","function pendingOwner() view returns(address)","function distributed() view returns(uint256)","function elapsedDays() view returns(uint256)","function claimed(address) view returns(uint256)","function claim((uint256 cap,uint256 protectedAmount,bytes32 salt),uint160,(bytes32 hash,uint256 sum)[]) returns(uint256)","function reserved() view returns(uint256)","function version() view returns(uint256)","event Claimed(address indexed wallet,uint256 amount)"];
const tokenAbi=["function balanceOf(address) view returns(uint256)"];
const ui={wallet:null,proof:null,snapshot:null,busy:false,epoch:0}; let lang="zh",reader=null,pool=null,token=null;
const PROOF_MAX=(1n<<128n)-1n;
const network=e.Network.from(56), cfgOk=c.chainId===56&&e.isAddress(c.pool)&&e.isAddress(c.token)&&/^0x[0-9a-f]{64}$/i.test(c.root);
const contracts=u=>{const r=new e.JsonRpcProvider(u,network,{staticNetwork:network,batchMaxCount:1});return [r,new e.Contract(c.pool,abi,r),new e.Contract(c.token,tokenAbi,r)]};
const rpcUrls=["https://bsc-dataseed.bnbchain.org","https://bsc-rpc.publicnode.com"];
const eq=(a,b)=>String(a).toLowerCase()===String(b).toLowerCase();
const amount=n=>{const s=e.formatUnits(n,18);const [left,right]=s.split(".");const remainder=(right||"").replace(/0+$/,"");return left.replace(/\B(?=(\d{3})+(?!\d))/g,",")+(remainder?"."+remainder:"")+" Anome token"};
const status=s=>{$("notice").textContent=s};
function parseProof(raw){
 const hex=s=>typeof s==="string"&&/^0x[0-9a-f]{64}$/i.test(s);
 const dec=s=>typeof s==="string"&&/^(0|[1-9][0-9]{0,49})$/.test(s);
 if(!raw||raw.version!==2||raw.chainId!==56||!e.isAddress(raw.wallet)||!hex(raw.root)||!dec(raw.cap)||!dec(raw.protectedAmount)||!hex(raw.salt)||!dec(raw.mask)||!Array.isArray(raw.siblings)||raw.siblings.length>160)throw Error("proof");
 const cap=BigInt(raw.cap), base=BigInt(raw.protectedAmount), mask=BigInt(raw.mask), zero=e.ZeroHash;
 if(cap===0n||cap>PROOF_MAX||base>cap||eq(raw.salt,zero)||mask>=1n<<160n)throw Error("proof");
 const alloc=[cap,base,raw.salt]; const wallet=e.getAddress(raw.wallet);
 let h=e.keccak256(e.AbiCoder.defaultAbiCoder().encode(["uint8","uint256","address","uint256","uint256","bytes32"],[0,56,wallet,...alloc]));
 let sum=cap, key=BigInt(wallet), k=0;
 const nodes=raw.siblings.map(o=>{if(!o||!hex(o.hash)||eq(o.hash,zero)||!dec(o.sum)||BigInt(o.sum)===0n)throw Error("proof");return [o.hash,BigInt(o.sum)]});
 for(let d=0n;d<160n;d++){
  const [j,other]=mask>>d&1n?(nodes[k++]??(()=>{throw Error("proof")})()):[zero,0n];
  const pairs=key>>d&1n?[j,other,h,sum]:[h,sum,j,other];
  h=e.solidityPackedKeccak256(["bytes1","bytes32","uint256","bytes32","uint256"],["0x01",...pairs]);sum+=other;
  if(sum>PROOF_MAX)throw Error("proof");
 }
 if(k!==nodes.length||!eq(h,raw.root))throw Error("proof");
 return {wallet,cap,base,alloc,mask,nodes,root:h,sum};
}
async function choose(){
 if(!cfgOk)throw Error("config");
 for(const u of rpcUrls){
  try{
   [reader,pool,token]=contracts(u);
   const actualChain=await reader.send("eth_chainId",[]);
   if(actualChain!=="0x38")throw Error("chain");
   const [tok,root,start,total,days,step]=await Promise.all([pool.token(),pool.root(),pool.start(),pool.INITIAL_TOTAL(),pool.DAYS(),pool.daySeconds()]);
   if(!eq(tok,c.token)||!/^0x[0-9a-f]{64}$/i.test(root)||start!==BigInt(c.start)||total!==BigInt(c.total)||days!==60n||step!==86400n)throw Error("configuration differs");
   return;
  }catch{reader=null;pool=null;token=null}
 }
 throw Error("read");
}
async function refresh(){
 const id=++ui.epoch;
 ui.snapshot=null;paint();
 try{
  if(!reader)await choose();
  const block=await reader.send("eth_blockNumber",[]);
  const at={blockTag:Number(BigInt(block))};
  const [day,owner,pending,distributed,balance,pay,r,cap]=await Promise.all([pool.elapsedDays(at),pool.owner(at),pool.pendingOwner(at),pool.distributed(at),token.balanceOf(c.pool,at),ui.wallet?pool.claimed(ui.wallet,at):Promise.resolve(0n),pool.root(at),pool.reserved(at)]);
  if(id!==ui.epoch)return;
  const currentProof=ui.proof&&eq(ui.proof.root,r)&&ui.proof.sum===cap;
  const n=currentProof&&eq(ui.proof.wallet,ui.wallet)?ui.proof.cap:null;
  const linear=n===null?0n:n*day/60n;
  const vested=n===null?0n:linear>ui.proof.base?linear:ui.proof.base;
  ui.snapshot={day,n,pay,root:r,eligible:n!==null,available:vested>pay?vested-pay:0n,balance,fullyFunded:balance>=cap-distributed,ready:c.transactionsEnabled===true&&e.isAddress(c.expectedOwner)&&(eq(owner,c.expectedOwner)||eq(owner,e.ZeroAddress))&&eq(pending,e.ZeroAddress)};
  paint();
 }catch{if(id===ui.epoch){status(t("暂时无法核对链上数据，未发送交易。","Unable to verify on-chain data. No transaction sent."));$("claim").disabled=true}}
}
function paint(){
 const s=ui.snapshot;
 for(const name of ["allocation","claimed","claimable"])$(name).textContent="—";
 if(s?.eligible){$("allocation").textContent=amount(s.n);$("claimed").textContent=amount(s.pay);$("claimable").textContent=amount(s.available)}
 
 $("walletLabel").textContent=ui.wallet?ui.wallet.slice(0,6)+"…"+ui.wallet.slice(-4):t("连接钱包","Connect wallet");
 $("claim").disabled=!(s?.ready&&s?.fullyFunded&&s.available>0n&&!ui.busy);
 if(!s)return;
 if(!s.ready){status(t("领取尚未开放。你可以查看进度和链上合约。","Claims are not open yet. You can view the schedule and the on-chain contract."));return}
 if(!s.fullyFunded){status(t("池子尚未足额入资，领取未开放。","The pool is not fully funded yet."));return}
 if(s.day===0n){status(t("尚未开放领取。","Claims have not opened."));return}
 if(ui.proof&&!eq(ui.proof.root,s.root)){status(t("白名单已更新，请导入最新版资格文件。","The whitelist has changed. Import your latest proof."));return}
 if(ui.proof&&ui.wallet&&!eq(ui.proof.wallet,ui.wallet)){status(t("当前钱包与资格文件不符。","The selected proof belongs to a different wallet."));return}
 if(!s.eligible)status(t("请连接白名单钱包查看领取信息。","Connect an eligible wallet to view claim details."));
 else if(!ui.busy)status(t("已核对你的链上额度。","Your allocation has been verified."));
}
function clock(){
 const now=Math.floor(Date.now()/1000), left=Math.max(0,c.start-now), days=ui.snapshot?Number(ui.snapshot.day):now<c.start?0:Math.min(60,Math.floor((now-c.start)/86400)+1);
 const out=(id,str)=>{if($(id).textContent!==str)$(id).textContent=str;};
 out("countTag",t("计划开放","Scheduled opening"));out("count-title",left?t("距离开始领取","First unlock in"):days===60?t("60 天已全数解锁","All 60 tranches unlocked"):t("解锁进行中","Unlock in progress"));
 $("countPieces").hidden=left===0;
 const values=[Math.floor(left/86400),Math.floor(left/3600)%24,Math.floor(left/60)%60,left%60];
 ["Days","Hours","Mins","Secs"].forEach((k,i)=>{out("count"+k,String(values[i]).padStart(2,"0"));out("count"+k+"Label",t(["天","小时","分","秒"][i],["Days","Hours","Min","Sec"][i]));});
 out("countSchedule",t("2027 年 1 月 25 日 00:00（UTC+8）开放首笔领取；3 月 25 日完成全部解锁。","First unlock: Jan 25, 2027 at 00:00 (UTC+8). Final unlock: Mar 25, 2027."));
 out("countDemo",t("领取尚未开放，请留意开始时间。","Claims are not open yet. See the schedule above."));
 $("countDemo").hidden=ui.snapshot?.ready===true;
 out("unlockTitleText",t("60 天解锁进度","60-day unlock progress"));
 out("unlockCount",t(days+" / 60 天",days+" / 60 days"));
 out("unlockTick0",t("第 0 天","Day 0"));out("unlockTick60",t("第 60 天","Day 60"));
 out("unlockNote",t("每天解锁 1/60","1/60 unlocks daily"));
 $("unlockBar").setAttribute("aria-valuenow",String(days)); $("unlockFill").style.width=(days/60*100)+"%";
}
function translate(){
 document.querySelectorAll("[data-i18n]").forEach(el=>{const pair=globalThis.POTATO_LAYOUT_LOCALE[el.dataset.i18n];if(pair)el.textContent=t(...pair)});
 $("proof")?.setAttribute("aria-label",t("领取资格凭证","Claim proof"));
 paint();clock();
}
$("language").addEventListener("click",()=>{lang=lang==="zh"?"en":"zh";document.documentElement.lang=lang==="zh"?"zh-CN":"en";$("langLabel").textContent=lang==="zh"?"EN":"中文";translate()});
function fold(trigger,target){$(trigger).addEventListener("click",()=>{const el=$(target);el.hidden=!el.hidden;$(trigger).setAttribute("aria-expanded",String(!el.hidden))});}
fold("toggleIntro","heroIntro");fold("toggleAttendance","attendanceDetails");
$("wishForm").addEventListener("submit",ev=>{ev.preventDefault(); $("wishDialog").showModal()});
$("wishClose").addEventListener("click",()=>$("wishDialog").close());
$("wishFinish").addEventListener("click",()=>$("wishDialog").close());
$("closeSuccess").addEventListener("click",()=>$("claimSuccess").close());
$("connect").addEventListener("click",async()=>{
 const w=globalThis.ethereum;if(!w){status(t("请在 TP 或其他支持 BSC 的钱包浏览器打开。","Open this page inside TP or another BSC wallet browser."));return}
 try{
  const [a]=await w.request({method:"eth_requestAccounts"});if(!e.isAddress(a))throw Error("account");
  if(await w.request({method:"eth_chainId"})!=="0x38"){try{await w.request({method:"wallet_switchEthereumChain",params:[{chainId:"0x38"}]})}catch{status(t("请在钱包中切换到 BSC 主网。","Switch to BSC mainnet in your wallet."));return}}
  if(await w.request({method:"eth_chainId"})!=="0x38")throw Error("chain");
  ui.wallet=e.getAddress(a);await refresh();
 }catch{status(t("钱包未连接。","Wallet not connected."))}
});
if(globalThis.ethereum?.on){
 ethereum.on("accountsChanged",()=>{ui.wallet=null;ui.proof=null;if($("proof"))$("proof").value="";refresh()});
 ethereum.on("chainChanged",()=>{ui.wallet=null;refresh()});
}
$("proof")?.addEventListener("change",async event=>{
 const f=event.target.files?.[0];ui.proof=null;
 try{if(!f||f.size>16384)throw Error("proof");ui.proof=parseProof(JSON.parse(await f.text()));await refresh();if(!ui.wallet)status(t("资格文件有效，请连接对应钱包。","Valid claim proof. Connect the matching wallet."))}
 catch{ui.proof=null;paint();status(t("资格文件无效：必须是本次活动的单钱包主网凭证。","Invalid file: use your individual proof for this mainnet campaign."))}
});
$("claim").addEventListener("click",async()=>{
 if($("claim").disabled||ui.busy||!ui.wallet||!ui.proof)return;
 const w=globalThis.ethereum, user=ui.wallet, p=ui.proof;
 if(!w)return;
 ui.busy=true;paint();
 try{
  if(await w.request({method:"eth_chainId"})!=="0x38")throw Error("chain");
  const [current]=await w.request({method:"eth_accounts"});if(!eq(current,user)||!eq(user,p.wallet))throw Error("account");
  const signer=await new e.BrowserProvider(w,network).getSigner(user);
  const tx=await new e.Contract(c.pool,abi,signer).claim(p.alloc,p.mask,p.nodes);
  const rec=await tx.wait();
  const event=rec?.logs.filter(l=>eq(l.address,c.pool)).map(l=>{try{return pool.interface.parseLog(l)}catch{return null}}).find(l=>l?.name==="Claimed"&&eq(l.args.wallet,user));
  if(rec?.status!==1||!eq(rec.to,c.pool)||!event)throw Error("receipt");
  await refresh();
  $("tx").href="https://bscscan.com/tx/"+rec.hash;$("tx").hidden=false;
  status(t("领取成功："+amount(event.args.amount),"Claim confirmed: "+amount(event.args.amount)));
  $("successCopy").textContent=t("恭喜你成功领取今天的 Anome token。你也可以去 XNOME 游戏厅对战。","You claimed your Anome token. You can also visit the XNOME game lobby.");$("claimSuccess").showModal();
 }catch{status(t("未核实领取成功。请在钱包查看交易状态。","Claim not verified. Check the transaction in your wallet."))}
 finally{ui.busy=false;const old=$("notice").textContent;paint();status(old)}
});
if(cfgOk){$("contract").href="https://bscscan.com/address/"+c.pool;$("contract").hidden=false}
translate();setInterval(clock,1000); refresh();setInterval(()=>{if(!ui.busy)refresh()},60000);

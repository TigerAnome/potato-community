(()=>{
"use strict";
const $=id=>document.getElementById(id), cfg=globalThis.POTATO_WISH, e=globalThis.ethers, eq=(a,b)=>String(a).toLowerCase()===String(b).toLowerCase();
const en=()=>document.documentElement.lang==="en", t=(z,l)=>en()?l:z;
const poolABI=["function anome() view returns(address)","function PERIOD() view returns(uint64)","function recipientCount() view returns(uint256)","function supportedAssetCount() view returns(uint256)","function enabledAssets(uint256) view returns(address)","function assetEnabled(address) view returns(bool)","function assets(address) view returns(uint64 nextRoundAt,uint64 rounds,uint256 perRecipient,uint256 reserved)","function freeBalance(address) view returns(uint256)","event Donation(address indexed donor,address indexed token,uint256 amount)"];
const tokABI=["function symbol() view returns(string)","function decimals() view returns(uint8)","function transfer(address,uint256) returns(bool)","event Transfer(address indexed from,address indexed to,uint256 value)"];
const network=e.Network.from(56), zero=e.ZeroAddress, status=s=>{$("wishDonationStatus").textContent=s};
const official="https://bscscan.com";
let selectedPool=null, reader=null, choices=[], busy=false, next=null, free=null;
const okAddress=e.isAddress(cfg?.pool)&&e.isAddress(cfg?.anome)&&cfg.recipientCount===101&&cfg.period===518400;
function title(a){
 if(eq(a.address,cfg.anome))return "Anome token";
 if(eq(a.address,zero))return "BNB";
 return a.symbol+" · "+a.address.slice(0,8)+"…"+a.address.slice(-5);
}
async function refresh(){
 if(!okAddress)return;
 for(const url of ["https://bsc-dataseed.bnbchain.org","https://bsc-rpc.publicnode.com"]){
  try{
   const r=new e.JsonRpcProvider(url,network,{staticNetwork:network,batchMaxCount:1});
   if(await r.send("eth_chainId",[])!=="0x38")throw Error("wrong chain");
   const q=new e.Contract(cfg.pool,poolABI,r);
   const [anome,period,n,count,enabled,state,balance]=await Promise.all([q.anome(),q.PERIOD(),q.recipientCount(),q.supportedAssetCount(),q.assetEnabled(cfg.anome),q.assets(cfg.anome),q.freeBalance(cfg.anome)]);
   if(!eq(anome,cfg.anome)||period!==518400n||n!==101n||count<1n||count>256n||!enabled)throw Error("pool mismatch");
   const known=[{address:cfg.anome,symbol:"Anome token",decimals:18}];
   const addresses=await Promise.all(Array.from({length:Number(count)},(_,i)=>q.enabledAssets(i)));
   if(!addresses.some(a=>eq(a,cfg.anome)))throw Error("ANOME missing");
   for(const address of addresses){
    if(eq(address,cfg.anome))continue;
    if(eq(address,zero)){known.push({address,symbol:"BNB",decimals:18});continue}
    try{
     const c=new e.Contract(address,tokABI,r), [d,s]=await Promise.all([c.decimals(),c.symbol()]);
     if(d<=36n&&d>=0n&&typeof s==="string"&&/^[\p{L}\p{N}_.-]{1,16}$/u.test(s))known.push({address,decimals:Number(d),symbol:s});
    }catch{/* unverified display metadata: do not send */}
   }
   reader=r;selectedPool=q;choices=known;next=state.nextRoundAt;free=balance;
   $("wishContract").hidden=true;$("wishContractLink").href=official+"/address/"+cfg.pool;$("wishContractLink").hidden=false;
   render();return;
  }catch{}
 }
 reader=null;selectedPool=null;choices=[];render();
 $("wishPoolState").hidden=false;
 $("wishPoolState").textContent=t("暂未能读取主网祈福池，请不要转账。","Could not verify the mainnet pool. Do not send funds.");
}
function render(){
 $("wishTip").textContent=t("捐赠自愿，心愿内容不会上链。","Donation is optional. Your wish is never sent on-chain.");
 $("wishTokenLabel").textContent=t("选择捐赠资产","Donation asset");$("wishQuantity").textContent=t("捐赠数量","Amount");
 $("wishDonateNow").textContent=t("确认捐赠","Confirm donation");$("wishReceiptLink").textContent=t("查看链上交易","View on-chain transaction");
 const select=$("wishChoice");const prev=select.value;select.replaceChildren(...choices.map(a=>{const opt=document.createElement("option");opt.value=a.address;opt.textContent=title(a);return opt;}));
 if(choices.some(a=>eq(a.address,prev)))select.value=prev;
 select.disabled=!choices.length||busy; $("wishDonateNow").disabled=!selectedPool||busy;
 assetDetail();
 if(next!==null&&free!==null&&selectedPool){$("wishPoolState").hidden=false;const date=new Intl.DateTimeFormat(en()?"en-GB":"zh-CN",{year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",timeZone:"Asia/Shanghai",hour12:false}).format(Number(next)*1000);$("wishPoolState").textContent=t("Anome token 可分配余额："+e.formatUnits(free,18)+" · 最早可结算："+date+"（UTC+8）","Anome token available: "+e.formatUnits(free,18)+" · Earliest settlement: "+date+" (UTC+8)");}
}
function assetDetail(){
 const detail=$("wishAssetAddress");
 if(!okAddress){detail.textContent=t("祈福池地址暂不可用。","Wishing pool address is unavailable.");return;}
 const label=t("祈福池地址：","Wishing pool: ");
 const link=document.createElement("a");
 link.href=official+"/address/"+cfg.pool;
 link.target="_blank";
 link.rel="noopener noreferrer";
 link.textContent=cfg.pool;
 link.title=t("在 BscScan 查看池内资产","View pool assets on BscScan");
 link.setAttribute("aria-label",link.title+" "+cfg.pool);
 link.style.cssText="color:var(--soft);text-decoration:underline;overflow-wrap:anywhere";
 detail.replaceChildren(label,link);
}
$("wishChoice").addEventListener("change",assetDetail);
$("language").addEventListener("click",()=>queueMicrotask(render));
$("wishForm").addEventListener("submit",ev=>{ev.preventDefault();status("");render();$("wishDialog").showModal();if(!selectedPool)void refresh();});
for(const id of ["wishClose","wishFinish"])$(id).addEventListener("click",()=>$("wishDialog").close());
$("donationMain").addEventListener("submit",async ev=>{
 ev.preventDefault();if(busy||!selectedPool)return;
 const a=choices.find(a=>eq(a.address,$("wishChoice").value)), val=$("wishValue").value.trim();
 if(!a||!(/^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(val))){status(t("请输入正数金额。","Enter a positive amount."));return}
 let amount;try{amount=e.parseUnits(val,a.decimals);if(amount<=0n)throw Error()}catch{status(t("金额或小数位无效。","Invalid amount or decimal precision."));return}
 const w=globalThis.ethereum;if(!w){status(t("请用支持 BSC 的钱包浏览器打开本页。","Open this page in a BSC wallet browser."));return}
 busy=true;render();$("wishReceiptLink").hidden=true;
 try{
  const [account]=await w.request({method:"eth_requestAccounts"});
  if(!e.isAddress(account)||await w.request({method:"eth_chainId"})!=="0x38"){status(t("请先在钱包里切换到 BSC 主网。","Switch to BSC mainnet in your wallet."));return}
  if(!await selectedPool.assetEnabled(a.address))throw Error("disabled");
  const signer=await new e.BrowserProvider(w,network).getSigner(account);
  const native=eq(a.address,zero);
  status(t("请在钱包核对币种、数量和收款池后确认。","Check the asset, amount, and destination in your wallet."));
  const tx=native?await signer.sendTransaction({to:cfg.pool,value:amount}):await new e.Contract(a.address,tokABI,signer).transfer(cfg.pool,amount);
  const r=await tx.wait(1), intf=new e.Interface(native?poolABI:tokABI), event=native?"Donation":"Transfer";
  const logs=r?.logs??[];const matching=logs.filter(l=>eq(l.address,native?cfg.pool:a.address)).map(l=>{try{return intf.parseLog(l)}catch{return null}}).find(log=>log?.name===event&&eq(log.args[0],account)&&eq(log.args[1],native?zero:cfg.pool)&&log.args[2]===amount);
  if(r?.status!==1||!eq(r.to,native?cfg.pool:a.address)||!matching)throw Error("receipt");
  $("wishReceiptLink").href=official+"/tx/"+r.hash;$("wishReceiptLink").hidden=false;
  $("wishText").value="";$("wishValue").value="";
  status(t("捐赠已在主网确认。","Donation confirmed on mainnet."));void refresh();
 }catch(err){
  const cancel=err?.code===4001||err?.code==="ACTION_REJECTED";
  status(cancel?t("已取消，未确认转账。","Cancelled. No transfer confirmed."):t("未能确认到账，请先查看钱包交易记录，不要重复转账。","Receipt not verified. Check your wallet before trying again."));
 }finally{busy=false;render()}
});
if(okAddress)void refresh();
})();

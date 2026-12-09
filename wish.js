(()=>{
"use strict";
const $=id=>document.getElementById(id), cfg=globalThis.POTATO_WISH, e=globalThis.ethers, eq=(a,b)=>String(a).toLowerCase()===String(b).toLowerCase();
const en=()=>document.documentElement.lang==="en", t=(z,l)=>en()?l:z;
const poolABI=["function anome() view returns(address)","function PERIOD() view returns(uint64)","function recipientCount() view returns(uint256)","function supportedAssetCount() view returns(uint256)","function enabledAssets(uint256) view returns(address)","function assetEnabled(address) view returns(bool)","function assets(address) view returns(uint64 nextRoundAt,uint64 rounds,uint256 perRecipient,uint256 reserved)","function freeBalance(address) view returns(uint256)","event Donation(address indexed donor,address indexed token,uint256 amount)"];
const tokABI=["function symbol() view returns(string)","function decimals() view returns(uint8)","function transfer(address,uint256) returns(bool)","event Transfer(address indexed from,address indexed to,uint256 value)"];
const network=e.Network.from(56), zero=e.ZeroAddress, status=s=>{$("wishDonationStatus").textContent=s};
const official="https://bscscan.com";
const nftAddress="0x74f75f2A96Dedc215dBEA82f4e1632Fb35B18F3b";
const nftABI=["function pool() view returns(address)","function anome() view returns(address)","function donateAndMint(uint256 amount,string wish) returns(uint256)","event WishDonated(address indexed donor,uint256 indexed tokenId,uint256 amount)"];
const erc20abi=["function balanceOf(address) view returns(uint256)","function allowance(address,address) view returns(uint256)","function approve(address,uint256) returns(bool)","event Transfer(address indexed from,address indexed to,uint256 value)","event Approval(address indexed owner,address indexed spender,uint256 value)"];
const nftTransfer=new e.Interface(["event Transfer(address indexed from,address indexed to,uint256 indexed tokenId)"]);
let unresolvedDonation=null;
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
 $("wishTip").textContent=t("捐赠自愿。心愿可能在水面展示，并与钱包地址一起永久公开。请勿填写个人信息。NFT 归祈福池。","Donating is optional. Wishes may appear on the pool surface. Your wish and wallet address may be permanently public. Do not include personal information. The NFT goes to the pool.");
 $("wishTokenLabel").textContent=t("选择捐赠资产","Donation asset");$("wishQuantity").textContent=t("捐赠数量（ANOME）","Amount (ANOME)");
 $("wishDonateNow").textContent=donateLabel();renderWishSteps();
 $("wishOtherOption").textContent=t("其他","Other");
 $("wishCustomLabel").textContent=t("手动输入 ANOME 数量","Enter ANOME amount");
 const l=$("wishReceiptLink");l.textContent=l.dataset.kind==="approve"?t("查看授权交易","View approval transaction"):t("查看链上交易","View on-chain transaction");
 $("wishStepTip").textContent=t("首次使用可能需要先在钱包授权本次 ANOME 金额；捐赠和铸造在下一笔交易中一起完成。","First use may require a separate approval for this ANOME amount. The donation and mint happen together in the following transaction.");
 const select=$("wishChoice");const prev=select.value;select.replaceChildren(...choices.filter(a=>eq(a.address,cfg.anome)).map(a=>{const opt=document.createElement("option");opt.value=a.address;opt.textContent=title(a);return opt;}));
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
$("wishForm").addEventListener("submit",ev=>{ev.preventDefault();if(!unresolvedDonation){prepared=null;approvalChecked=false;finished=false;status("");$("wishValue").value="";$("wishAmountPreset").value="1";applyPreset();}render();$("wishDialog").showModal();if(!selectedPool)void refresh();});
for(const id of ["wishClose","wishFinish"])$(id).addEventListener("click",()=>$("wishDialog").close());
let prepared=null, boundWallet=null, approvalChecked=false, finished=false, walletPrompt=null;
const nInterface=new e.Interface(nftABI), aInterface=new e.Interface(erc20abi);
const walletStages={
 inspect:["检查余额并继续","Check balances and continue"],
 connect:["连接钱包","Connect wallet"],
 approve:["打开钱包授权","Open wallet to approve"],
 mint:["打开钱包确认捐赠","Open wallet to donate"],
 pending:["查看上次交易","Check previous transaction"],
};
function renderWishSteps(){
 const action=waiting?.kind||walletPrompt||prepared?.kind;
 const stage=finished?3:action==="mint"||approvalChecked?2:1;
 const names=en()?["Authorize","Donate","Done"]:["授权","捐赠","完成"];
 for(const group of [$("wishSteps"),$("wishSuccessSteps")]){
  group.setAttribute("aria-label",t("祈福进度","Donation progress"));
  const current=group.id==="wishSuccessSteps"?3:stage;
  for(const el of group.querySelectorAll("[data-step]")){
   const n=Number(el.dataset.step),done=n<current;
   el.dataset.state=done?"done":n===current?"current":"next";
   if(n===current)el.setAttribute("aria-current","step");else el.removeAttribute("aria-current");
   el.querySelector(".fortune-step-no").textContent=done?"✓":String(n);
   el.querySelector("[data-step-title]").textContent=names[n-1];
  }
 }
 $("wishDonateNow").dataset.action=action==="approve"?"approve":action==="mint"?"mint":"check";
}
function donateLabel(){const pair=walletStages[unresolvedDonation?"pending":prepared?.kind||"inspect"];return t(pair[0],pair[1]);}
function invalidate(){prepared=null;approvalChecked=false;finished=false;if(!busy&&!unresolvedDonation){status("");render();}}
function applyPreset(){
 const isOther=$("wishAmountPreset").value==="other";
 $("wishCustomAmount").hidden=!isOther;$("wishValue").required=isOther;
 for(const button of $("wishAmountGrid").querySelectorAll("button[data-wish-amount]"))button.setAttribute("aria-pressed",String(button.dataset.wishAmount===$("wishAmountPreset").value));
}
$("wishAmountGrid").addEventListener("click",event=>{
 const button=event.target.closest("button[data-wish-amount]");
 if(!button||busy||unresolvedDonation)return;
 const chosen=button.dataset.wishAmount;
 if(!["1","100","1000","10000","other"].includes(chosen))return;
 $("wishAmountPreset").value=chosen;
 applyPreset();invalidate();if($("wishValue").required)$("wishValue").focus();
});
$("wishValue").addEventListener("input",invalidate);
$("wishText").addEventListener("input",invalidate);
function describeError(err,phase){
 const code=err?.code??err?.error?.code;
 if(code===4001||code==="ACTION_REJECTED") return t("你已取消钱包操作。","Wallet request cancelled.");
 if(code===-32002)return t("钱包可能还有未处理的请求，请先打开钱包检查。","A request may already be pending in your wallet.");
 if(code===4900||code===4901)return t("钱包已断开或没有连接 BSC 主网，请检查网络。","Wallet disconnected or not on BSC mainnet.");
 if(code===4200||code===-32601||code==="UNSUPPORTED_OPERATION")return t("当前钱包不支持这一步。请确认是在钱包 App 的 DApp 浏览器中打开。","This wallet does not support this step. Use the wallet app’s DApp browser.");
 if(code==="INSUFFICIENT_FUNDS")return t("钱包提示 BNB 手续费不足。","The wallet reported insufficient BNB for gas.");
 return phase==="inspect"?t("没能完成余额或手续费检查，尚未向钱包发送交易请求。","Balance or fee check failed. No wallet transaction was requested."):phase==="connect"?t("钱包连接没有完成，请回到钱包确认或检查待处理请求。","Wallet connection did not complete. Check your wallet for a pending request."):t("钱包没有返回交易号。请先检查钱包记录，不要连续提交。","The wallet did not return a transaction hash. Check its history before trying again.");
}
function walletForPage(){
 const w=globalThis.ethereum;
 if(typeof w?.request!=="function")return null;
 if(w!==boundWallet){
  boundWallet=w;
  for(const k of ["accountsChanged","chainChanged","disconnect"]){try{w.on?.(k,invalidate);}catch{}}
 }
 return w;
}
function snapshot(){
 const preset=$("wishAmountPreset").value;
 const val=preset==="other"?$("wishValue").value.trim():preset,wish=$("wishText").value.trim();
 if(!wish||new TextEncoder().encode(wish).length>280||/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(wish)){status(t("心愿需为 1–280 字节（约 93 个汉字），不能含控制字符。","Use 1–280 UTF-8 bytes, without control characters."));return null;}
 if(!eq($("wishChoice").value,cfg.anome)||!(/^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(val))){status(t("请输入正数 ANOME 金额。","Enter a positive ANOME amount."));return null;}
 let amount;try{amount=e.parseUnits(val,18);if(amount<=0n||amount>e.MaxUint256)throw Error()}catch{status(t("金额或小数位无效。","Invalid amount or number of decimals."));return null;}
 return {val,amount,wish};
}
function validHash(h){return typeof h==="string"&&/^0x[0-9a-f]{64}$/i.test(h);}
function showLink(hash,kind){
 const a=$("wishReceiptLink");a.href=official+"/tx/"+hash;a.dataset.kind=kind;a.textContent=kind==="approve"?t("查看授权交易","View approval transaction"):t("查看链上交易","View on-chain transaction");a.hidden=false;
}
let waiting=null,checking=false;
const pendingKey="potato-wish-pending-bsc-v1:"+nftAddress.toLowerCase();
function keep(tx){waiting=tx;unresolvedDonation=tx.hash;try{sessionStorage.setItem(pendingKey,JSON.stringify({...tx,amount:String(tx.amount)}));}catch{}}
function drop(){waiting=null;unresolvedDonation=null;try{sessionStorage.removeItem(pendingKey);}catch{}}
try{
 const data=JSON.parse(sessionStorage.getItem(pendingKey)||"null");
 if(data&&validHash(data.hash)&&["approve","mint"].includes(data.kind)&&e.isAddress(data.account)&&/^[0-9]{1,78}$/.test(data.amount)){
  const amount=BigInt(data.amount);
  if(amount>0n&&amount<=e.MaxUint256){
   keep({hash:data.hash,kind:data.kind,account:data.account,amount});showLink(data.hash,data.kind);
   status(t("正在恢复上次链上交易状态。","Resuming your previous transaction."));
  }
 }
}catch{}
$("wishSuccessClose").addEventListener("click",()=>$("wishSuccess").close());
$("wishSuccess").addEventListener("close",()=>{
 requestAnimationFrame(()=>window.scrollTo({top:0,left:0,behavior:"instant"}));
});
function showSuccess(tx,id){
 const modal=$("wishSuccess");
 finished=true;renderWishSteps();
 $("wishSuccessTitle").textContent=t("祈福成功","Wish confirmed");
 $("wishSuccessCopy").textContent=t("已捐赠 "+e.formatUnits(tx.amount,18).replace(/\.0$/,"")+" ANOME，心愿 NFT #"+id+" 已铸造给祈福池。","Donation of "+e.formatUnits(tx.amount,18).replace(/\.0$/,"")+" ANOME confirmed. Wish NFT #"+id+" was minted to the pool.");
 $("wishSuccessBlessing").textContent=t("恭喜祈福成功！九路财神加持，祝你好运满满。去 XNOME 抽张卡，试试手气吧！","Congratulations! May the nine Gods of Wealth bring you good fortune. Try your luck with a card draw on XNOME!");
 $("wishSuccessDrawLabel").textContent=t("去 XNOME 抽卡","Draw cards on XNOME");
 $("wishSuccessTx").href=official+"/tx/"+tx.hash;
 $("wishSuccessTx").textContent=t("查看链上交易","View on-chain transaction");
 $("wishSuccessClose").textContent=t("关闭","Close");
 if($("wishDialog").open)$("wishDialog").close();
 if(!modal.open)modal.showModal();$("wishSuccessTitle").focus({preventScroll:true});
}
async function autoCheck(){
 if(!waiting||!reader||checking)return;
 checking=true;
 try{await checkPending()}finally{checking=false;render()}
}
async function checkPending(){
 if(!waiting||!reader)return;
 let r=null;try{r=await reader.getTransactionReceipt(waiting.hash);}catch{}
 if(!r){status(t("还未确认。请从钱包或交易链接核对，不要重复提交。","Not confirmed yet. Check your wallet or the transaction link; do not resubmit."));return;}
 const tx=waiting;drop();
 if(r.status!==1){status(t("链上交易失败，未完成这一笔操作。","The transaction failed on-chain."));return;}
 const decode=(abi,l)=>{try{return abi.parseLog(l)}catch{return null}};
 if(tx.kind==="approve"){
  const approved=eq(r.to,cfg.anome)&&r.logs.some(l=>{if(!eq(l.address,cfg.anome))return false;const p=decode(aInterface,l);return p?.name==="Approval"&&eq(p.args[0],tx.account)&&eq(p.args[1],nftAddress)&&p.args[2]===tx.amount;});
  if(!approved){status(t("未核实到本次授权，请先查看钱包记录。","Could not verify the approval. Check wallet history first."));return;}
  approvalChecked=true;
  status(t("授权已确认，还没有捐赠。请点「检查余额并继续」进入捐赠。","Approval confirmed. No donation yet. Select Check balances and continue."));return;
 }
 const done=r.logs.filter(l=>eq(l.address,nftAddress)).map(l=>decode(nInterface,l)).find(l=>l?.name==="WishDonated"&&eq(l.args[0],tx.account)&&l.args[2]===tx.amount);
 const paid=r.logs.filter(l=>eq(l.address,cfg.anome)).map(l=>decode(aInterface,l)).some(l=>l?.name==="Transfer"&&eq(l.args[0],tx.account)&&eq(l.args[1],cfg.pool)&&l.args[2]===tx.amount);
 const minted=done&&r.logs.filter(l=>eq(l.address,nftAddress)).map(l=>decode(nftTransfer,l)).some(l=>l?.name==="Transfer"&&eq(l.args[0],zero)&&eq(l.args[1],cfg.pool)&&l.args[2]===done.args[1]);
 if(!eq(r.to,nftAddress)||!minted||!paid){keep(tx);status(t("交易存在，但页面未核实捐赠与铸造结果。请不要再次发送。","Transaction found, but donation and mint are not verified. Do not send again."));return;}
 $("wishText").value="";$("wishValue").value="";$("wishAmountPreset").value="1";applyPreset();showSuccess(tx,done.args[1]);
 status(t("捐赠已到账，心愿 NFT #"+done.args[1]+" 已铸造给祈福池。","Donation received. Wish NFT #"+done.args[1]+" was minted to the pool."));void refresh();
}
$("donationMain").addEventListener("submit",async ev=>{
 ev.preventDefault();if(busy)return;
 if(waiting){busy=true;try{await autoCheck()}finally{busy=false;render()}return;}
 if(!selectedPool||!reader){status(t("还未连接到 BSC 公共节点，未发起钱包交易。","BSC data is unavailable. No wallet transaction was requested."));return;}
 const snap=snapshot();if(!snap)return;
 const picked=prepared;const w=walletForPage();
 if(!w){status(t("此浏览器未检测到钱包。请在钱包 App 内的 DApp 浏览器打开。","No wallet detected. Open in your wallet app’s DApp browser."));return;}
 let phase="inspect";busy=true;
 try{
  if(picked?.kind==="connect"&&picked.w===w){
   prepared=null;phase="connect";
   const accounts=await w.request({method:"eth_requestAccounts"});
   if(!e.isAddress(accounts?.[0]))throw Error("no account");
   status(t("钱包已连接，请点「检查余额并继续」。","Wallet connected. Select Check balances and continue."));return;
  }
  if(picked&&["approve","mint"].includes(picked.kind)){
   prepared=null;
   if(picked.w!==w||picked.wish!==snap.wish||picked.amount!==snap.amount||Date.now()>picked.until){status(t("信息已变化或检查已过期，请重新检查余额。","Details changed or the check expired. Please check balances again."));return;}
   phase=picked.kind;walletPrompt=picked.kind;
   // This call is made directly on the user's click, before any await.
   const request=w.request({method:"eth_sendTransaction",params:[picked.tx]});
   render();status(picked.kind==="approve"?t("请在钱包确认本次授权；这一步不会捐赠。","Confirm the allowance in your wallet; this does not donate."):t("请在钱包确认 ANOME 捐赠和 NFT 铸造。","Confirm the donation and NFT mint in your wallet."));
   const hash=await request;
   if(!validHash(hash))throw Error("wallet returned no valid hash");
   keep({hash,kind:picked.kind,account:picked.account,amount:snap.amount});
   showLink(hash,picked.kind);status(t("钱包已提交，等待上链确认。不要重复提交。","Wallet submitted the request. Do not submit again while it confirms."));
   await autoCheck();return;
  }
  prepared=null;
  status(t("正在检查接入账户、ANOME 余额和 BNB 手续费。","Checking account, ANOME balance and BNB fees."));
  const [accounts,chain]=await Promise.all([w.request({method:"eth_accounts"}),w.request({method:"eth_chainId"})]);
  const account=accounts?.[0];
  if(!e.isAddress(account)){prepared={kind:"connect",w};status(t("尚未连接钱包。请点「连接钱包」。","Wallet not connected. Select Connect wallet."));return;}
  if(BigInt(chain)!==56n){status(t("请在钱包切到 BSC 主网，再检查余额。","Switch to BSC mainnet in your wallet, then check balances."));return;}
  const readToken=new e.Contract(cfg.anome,erc20abi,reader), nft=new e.Contract(nftAddress,nftABI,reader);
  const [dest,asset,enabled,bal,allow,bnb,priceHex]=await Promise.all([nft.pool(),nft.anome(),selectedPool.assetEnabled(cfg.anome),readToken.balanceOf(account),readToken.allowance(account,nftAddress),reader.getBalance(account,"latest"),reader.send("eth_gasPrice",[])]);
  if(!enabled||!eq(dest,cfg.pool)||!eq(asset,cfg.anome)){status(t("祈福池合约校验失败，未打开钱包。","Pool contract verification failed. Wallet not opened."));return;}
  if(bal<snap.amount){status(t("这个 BSC 钱包的 ANOME 余额不足。","This BSC wallet does not have enough ANOME."));return;}
  const price=BigInt(priceHex);if(price<=0n)throw Error("gas price");
  const kind=allow<snap.amount?"approve":"mint";approvalChecked=kind==="mint";
  const tx={from:account,to:kind==="approve"?cfg.anome:nftAddress,data:kind==="approve"?aInterface.encodeFunctionData("approve",[nftAddress,snap.amount]):nInterface.encodeFunctionData("donateAndMint",[snap.amount,snap.wish]),value:"0x0"};
  // Do not send the actual wish to a public RPC before the user opens the wallet.
  const estimateTx=kind==="approve"?tx:{...tx,data:nInterface.encodeFunctionData("donateAndMint",[snap.amount,"x".repeat(new TextEncoder().encode(snap.wish).length)])};
  const gas=await reader.estimateGas(estimateTx);
  if(bnb<gas*price*12n/10n){status(t("这个 BSC 钱包的 BNB 不足以覆盖本步预计手续费。","This BSC wallet does not have enough BNB for this step."));return;}
  if(kind==="approve"&&bnb<(gas+600000n)*price*12n/10n){status(t("BNB 可能只够授权，不足以覆盖后续捐赠和铸造的保守估算。本次没有发起授权。","BNB may cover approval but not the conservative estimate for donation and mint. No approval has been requested."));return;}
  prepared={kind,w,account,amount:snap.amount,wish:snap.wish,tx,until:Date.now()+120000};
  status(kind==="approve"?t("检查通过，请点「打开钱包授权」。","Checks passed. Select Open wallet to approve."):t("检查通过，请点「打开钱包确认捐赠」。","Checks passed. Select Open wallet to donate."));
 }catch(err){status(describeError(err,phase));}finally{walletPrompt=null;busy=false;render();}
});
applyPreset();
window.addEventListener("focus",()=>void autoCheck());
document.addEventListener("visibilitychange",()=>{if(!document.hidden)void autoCheck();});
setInterval(()=>{if(!document.hidden)void autoCheck();},3500);
if(okAddress)void refresh().then(()=>autoCheck());
})();

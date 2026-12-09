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
const erc20abi=["function balanceOf(address) view returns(uint256)","function allowance(address,address) view returns(uint256)","function approve(address,uint256) returns(bool)","event Transfer(address indexed from,address indexed to,uint256 value)"];
const nftTransfer=new e.Interface(["event Transfer(address indexed from,address indexed to,uint256 indexed tokenId)"]);
let unresolvedDonation=null, approvalOutstanding=false;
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
 $("wishTip").textContent=t("捐赠自愿。提交捐赠交易后，心愿原文即可能被公开查看。","Donating is optional. Your wish may be visible as soon as the donation transaction is submitted, even if it fails.");
 $("wishTokenLabel").textContent=t("选择捐赠资产","Donation asset");$("wishQuantity").textContent=t("捐赠数量","Amount");
 $("wishDonateNow").textContent=t("确认捐赠","Confirm donation");$("wishReceiptLink").textContent=t("查看链上交易","View on-chain transaction");
 $("wishConsentText").textContent=t("我同意公开心愿原文与捐赠钱包地址。交易失败也可能留下永久记录。NFT 直接归祈福池，不可取回。请勿填写个人资料。","I agree to make my wish and donating wallet address public. Even a failed transaction may leave a permanent record. The NFT goes directly to the pool and cannot be recovered. Do not include personal information.");
 $("wishStepTip").textContent=t("首次使用可能需要先在钱包授权本次 ANOME 金额；捐赠和铸造在下一笔交易中一起完成。","First use may require a separate approval for this ANOME amount. The donation and mint happen together in the following transaction.");
 const select=$("wishChoice");const prev=select.value;select.replaceChildren(...choices.filter(a=>eq(a.address,cfg.anome)).map(a=>{const opt=document.createElement("option");opt.value=a.address;opt.textContent=title(a);return opt;}));
 if(choices.some(a=>eq(a.address,prev)))select.value=prev;
 select.disabled=!choices.length||busy; $("wishDonateNow").disabled=!selectedPool||busy||!!unresolvedDonation;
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
$("wishForm").addEventListener("submit",ev=>{ev.preventDefault();if(!unresolvedDonation){status("");$("wishPublicConsent").checked=false;}$("wishValue").value="";render();$("wishDialog").showModal();if(!selectedPool)void refresh();});
for(const id of ["wishClose","wishFinish"])$(id).addEventListener("click",()=>$("wishDialog").close());
$("donationMain").addEventListener("submit",async ev=>{
 ev.preventDefault();if(busy||!selectedPool||unresolvedDonation)return;
 const a=choices.find(a=>eq(a.address,$("wishChoice").value)), val=$("wishValue").value.trim();
 const wish=$("wishText").value.trim();
 if(!$("wishPublicConsent").checked){status(t("请先确认心愿公开上链。","Confirm public on-chain disclosure before proceeding."));return;}
 if(!wish||new TextEncoder().encode(wish).length>280||/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(wish)){status(t("心愿需为 1–280 字节（约 93 个汉字），不能含控制字符。","Use 1–280 UTF-8 bytes, without control characters."));return;}
 if(!a||!eq(a.address,cfg.anome)||!(/^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(val))){status(t("请输入正数 ANOME 金额。","Enter a positive ANOME amount."));return;}
 let amount;try{amount=e.parseUnits(val,18);if(amount<=0n||amount>e.MaxUint256)throw Error()}catch{status(t("金额或小数位无效。","Invalid amount or decimal precision."));return;}
 const w=globalThis.ethereum;if(!w){status(t("请用支持 BSC 的钱包浏览器打开本页。","Open this page in a BSC wallet browser."));return;}
 busy=true;render();$("wishReceiptLink").hidden=true;approvalOutstanding=false;
 let submitted=null, awaitingApproval=false;
 try{
  const [account]=await w.request({method:"eth_requestAccounts"});
  if(!e.isAddress(account)||await w.request({method:"eth_chainId"})!=="0x38"){status(t("请先在钱包里切换到 BSC 主网。","Switch to BSC mainnet in your wallet."));return;}
  const p=new e.BrowserProvider(w,network), signer=await p.getSigner(account);
  const readToken=new e.Contract(cfg.anome,erc20abi,p), token=readToken.connect(signer), nft=new e.Contract(nftAddress,nftABI,signer);
  const [dest,asset,enabled,bal,allow,gasBal,priceHex]=await Promise.all([nft.pool(),nft.anome(),selectedPool.assetEnabled(cfg.anome),readToken.balanceOf(account),readToken.allowance(account,nftAddress),p.getBalance(account),p.send("eth_gasPrice",[])]);
  if(!enabled||!eq(dest,cfg.pool)||!eq(asset,cfg.anome))throw Error("contract");
  if(bal<amount){status(t("这个 BSC 钱包的 ANOME 余额不足。","This BSC wallet does not have enough ANOME."));return;}
  const price=BigInt(priceHex);if(price<=0n)throw Error("gasPrice");
  let approveGas=0n,mintGas=600000n;
  if(allow<amount)approveGas=await token.approve.estimateGas(nftAddress,amount);else mintGas=await nft.donateAndMint.estimateGas(amount,wish);
  if(gasBal<(approveGas+mintGas)*price*12n/10n){status(t("这个 BSC 钱包的 BNB 不足以覆盖预计手续费。","This BSC wallet does not have enough BNB for estimated network fees."));return;}
  if(allow<amount){
   status(t("请先在钱包授权本次 ANOME 金额。授权不等于捐赠。","Approve only this ANOME amount in your wallet. Approval is not a donation."));
   const approval=await token.approve(nftAddress,amount,{gasLimit:approveGas*12n/10n});
   awaitingApproval=true;
   $("wishReceiptLink").href=official+"/tx/"+approval.hash;$("wishReceiptLink").textContent=t("查看授权交易","View approval transaction");$("wishReceiptLink").hidden=false;
   const ar=await approval.wait(1);if(ar?.status!==1)throw Error("approval");
   awaitingApproval=false;approvalOutstanding=true;
  }
  if(await w.request({method:"eth_chainId"})!=="0x38"||!eq((await w.request({method:"eth_accounts"}))[0],account))throw Error("walletChanged");
  const [nowBal,nowAllowance,gasNow,newPrice]=await Promise.all([readToken.balanceOf(account),readToken.allowance(account,nftAddress),p.getBalance(account,"pending"),p.send("eth_gasPrice",[])]);
  if(nowBal<amount||nowAllowance<amount)throw Error("changedBalance");
  const exact=await nft.donateAndMint.estimateGas(amount,wish),limit=exact*12n/10n;
  if(gasNow<limit*BigInt(newPrice)){status(t("BNB 不足，未发送捐赠交易。若已完成授权，可在钱包检查授权。","Not enough BNB. No donation transaction was sent. Check existing approvals in your wallet."));return;}
  status(t("请在钱包确认捐赠与铸造。心愿将永久公开。","Confirm donation and mint in your wallet. Your wish will be permanently public."));
  submitted=await nft.donateAndMint(amount,wish,{gasLimit:limit});
  unresolvedDonation=submitted.hash;
  $("wishReceiptLink").href=official+"/tx/"+submitted.hash;$("wishReceiptLink").textContent=t("查看链上交易","View on-chain transaction");$("wishReceiptLink").hidden=false;
  status(t("已发送，等链上确认。请勿重复捐赠。","Submitted. Waiting for confirmation. Do not send again."));
  const r=await submitted.wait(1);
  if(r?.status===0){unresolvedDonation=null;throw Error("reverted");}
  const decode=(abi,l)=>{try{return abi.parseLog(l)}catch{return null}};
  const logs=r?.logs??[];
  const done=logs.filter(l=>eq(l.address,nftAddress)).map(l=>decode(nft.interface,l)).find(l=>l?.name==="WishDonated"&&eq(l.args[0],account)&&l.args[2]===amount);
  const paid=logs.filter(l=>eq(l.address,cfg.anome)).map(l=>decode(readToken.interface,l)).some(l=>l?.name==="Transfer"&&eq(l.args[0],account)&&eq(l.args[1],cfg.pool)&&l.args[2]===amount);
  const minted=done&&logs.filter(l=>eq(l.address,nftAddress)).map(l=>decode(nftTransfer,l)).some(l=>l?.name==="Transfer"&&eq(l.args[0],zero)&&eq(l.args[1],cfg.pool)&&l.args[2]===done.args[1]);
  if(r?.status!==1||!eq(r.to,nftAddress)||!minted||!paid)throw Error("receipt");
  unresolvedDonation=null;approvalOutstanding=false;$("wishText").value="";$("wishValue").value="";$("wishPublicConsent").checked=false;
  status(t("捐赠已到账，心愿 NFT #"+done.args[1]+" 已直接铸造给祈福池。","Donation received. Wish NFT #"+done.args[1]+" was minted directly to the pool."));void refresh();
 }catch(err){
  const cancel=err?.code===4001||err?.code==="ACTION_REJECTED"||err?.info?.error?.code===4001;
  if(submitted&&err?.receipt?.status===0){unresolvedDonation=null;status(t("链上交易失败，未捐赠也未铸造；可点链接核对。","The transaction reverted. No donation or NFT was made. Check the transaction link."));}
  else if(submitted){status(t("未能确认捐赠与铸造结果，请从交易链接或钱包核对，不要重复转账。","Could not verify the donation and mint. Check the transaction link or wallet before sending again."));}
  else if(cancel){status(approvalOutstanding?t("捐赠已取消，本次授权可能仍有效；可在钱包检查或撤销。","Donation cancelled. The approval may still be active; check or revoke it in your wallet."):t("已取消，未发送捐赠。","Cancelled. No donation was sent."));}
  else if(awaitingApproval||approvalOutstanding){status(t("未能完成捐赠，可能已发送授权。请先在钱包检查，不要重复操作。","Donation did not complete. Approval may have been submitted. Check your wallet before retrying."));}
  else if(err?.code==="INSUFFICIENT_FUNDS"||err?.info?.error?.code===-32000&&/insufficient funds/i.test(err?.info?.error?.message??"")){status(t("钱包的 BNB 可能不足，请核对手续费。","Check that the wallet has enough BNB for fees."));}
  else{status(t("钱包未能完成请求。请先检查钱包交易记录、BSC 网络和余额，不要连续提交。","Wallet request did not complete. Check your wallet history, BSC network, and balances before retrying."));}
 }finally{busy=false;render();}
});
if(okAddress)void refresh();
})();

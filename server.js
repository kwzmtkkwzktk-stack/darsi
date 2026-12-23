const express = require('express');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const cookieParser = require('cookie-parser');
const path = require('path');

const app = express();
app.disable('x-powered-by');
app.use(express.json({limit:'20kb'}));
app.use(cookieParser());

const PORT = process.env.PORT || 10000;
const MONGODB_URI = process.env.MONGODB_URI;
const DB_NAME = process.env.DB_NAME || 'ibn_alhaytham';
const JWT_SECRET = process.env.JWT_SECRET;
const COOKIE_SECURE = process.env.NODE_ENV === 'production';

const userSchema = new mongoose.Schema({
  fullName: {type:String, required:true, trim:true, maxlength:120},
  email: {type:String, required:true, unique:true, lowercase:true, trim:true, maxlength:180},
  passwordHash: {type:String, required:true, select:false},
  accountType: {type:String, enum:['student','teacher','admin'], default:'student'},
  status: {type:String, enum:['pending','approved','rejected'], default:'pending'},
  createdAt: {type:Date, default:Date.now},
  approvedAt: {type:Date, default:null}
}, {versionKey:false});
const User = mongoose.model('User', userSchema);

function issueCookie(res, user) {
  const token = jwt.sign({sub:user._id.toString()}, JWT_SECRET, {expiresIn:'7d'});
  res.cookie('ibn_session', token, {
    httpOnly:true, secure:COOKIE_SECURE, sameSite:'lax',
    maxAge:7*24*60*60*1000, path:'/'
  });
}
async function auth(req,res,next) {
  try {
    const token=req.cookies.ibn_session;
    if(!token) return res.status(401).json({message:'يرجى تسجيل الدخول.'});
    const decoded=jwt.verify(token,JWT_SECRET);
    const user=await User.findById(decoded.sub);
    if(!user || user.status!=='approved') return res.status(403).json({message:'الحساب غير مفعل أو بانتظار الموافقة.'});
    req.user=user; next();
  } catch(e) { return res.status(401).json({message:'انتهت الجلسة. سجل الدخول مجدداً.'}); }
}
function adminOnly(req,res,next){
  if(req.user.accountType!=='admin') return res.status(403).json({message:'هذه الصفحة للإدارة فقط.'});
  next();
}
function publicUser(u){return {id:u._id.toString(),fullName:u.fullName,email:u.email,accountType:u.accountType,status:u.status};}

app.get('/api/health', (req,res)=>res.json({ok:true, database:mongoose.connection.readyState===1?'connected':'disconnected'}));

app.post('/api/auth/register', async(req,res)=>{
  try {
    const {fullName,email,password,accountType}=req.body||{};
    if(!fullName || fullName.trim().length<3) return res.status(400).json({message:'اكتب الاسم الكامل بشكل صحيح.'});
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email||''))) return res.status(400).json({message:'البريد الإلكتروني غير صحيح.'});
    if(typeof password!=='string' || password.length<8) return res.status(400).json({message:'كلمة المرور يجب أن تكون 8 أحرف على الأقل.'});
    if(!['student','teacher'].includes(accountType)) return res.status(400).json({message:'نوع الحساب غير صحيح.'});
    const normalized=String(email).trim().toLowerCase();
    if(await User.exists({email:normalized})) return res.status(409).json({message:'هذا البريد مسجل مسبقاً.'});
    const passwordHash=await bcrypt.hash(password,12);
    await User.create({fullName:fullName.trim(),email:normalized,passwordHash,accountType,status:'approved',approvedAt:new Date()});
    return res.status(201).json({message:'تم إنشاء الحساب وتفعيله بنجاح. يمكنك تسجيل الدخول الآن.'});
  } catch(e) { console.error('register:',e); return res.status(500).json({message:'حدث خطأ أثناء إنشاء الحساب.'}); }
});

app.post('/api/auth/login', async(req,res)=>{
  try {
    const {email,password}=req.body||{};
    const user=await User.findOne({email:String(email||'').trim().toLowerCase()}).select('+passwordHash');
    if(!user || !await bcrypt.compare(String(password||''),user.passwordHash)) return res.status(401).json({message:'البريد الإلكتروني أو كلمة المرور غير صحيحة.'});
    if(user.status==='pending') return res.status(403).json({message:'حسابك بانتظار موافقة الإدارة.'});
    if(user.status==='rejected') return res.status(403).json({message:'تم رفض طلب الحساب. راجع إدارة المنصة.'});
    issueCookie(res,user);
    return res.json({message:'تم تسجيل الدخول.',user:publicUser(user)});
  } catch(e) { console.error('login:',e); return res.status(500).json({message:'حدث خطأ أثناء تسجيل الدخول.'}); }
});

app.get('/api/auth/me',auth,(req,res)=>res.json({user:publicUser(req.user)}));
app.post('/api/auth/logout',(req,res)=>{res.clearCookie('ibn_session',{httpOnly:true,secure:COOKIE_SECURE,sameSite:'lax',path:'/'});res.json({message:'تم تسجيل الخروج.'});});

app.get('/api/admin/pending',auth,adminOnly,async(req,res)=>{
  const users=await User.find({status:'pending'}).sort({createdAt:1});
  res.json({users:users.map(publicUser)});
});
app.patch('/api/admin/users/:id/status',auth,adminOnly,async(req,res)=>{
  const {status}=req.body||{};
  if(!['approved','rejected'].includes(status)) return res.status(400).json({message:'الحالة غير صحيحة.'});
  const user=await User.findByIdAndUpdate(req.params.id,{status,approvedAt:status==='approved'?new Date():null},{new:true});
  if(!user) return res.status(404).json({message:'الحساب غير موجود.'});
  res.json({user:publicUser(user)});
});

app.use(express.static(path.join(__dirname),{extensions:['html']}));
app.get('*',(req,res)=>res.sendFile(path.join(__dirname,'index.html')));

async function start(){
  if(!MONGODB_URI) throw new Error('Missing MONGODB_URI environment variable');
  if(!JWT_SECRET) throw new Error('Missing JWT_SECRET environment variable');
  await mongoose.connect(MONGODB_URI,{dbName:DB_NAME,serverSelectionTimeoutMS:15000});
  console.log('MongoDB connected:',DB_NAME);

  // Optional secure first-admin creation. Set ADMIN_EMAIL and ADMIN_PASSWORD in Render.
  if(process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD){
    const email=process.env.ADMIN_EMAIL.trim().toLowerCase();
    const exists=await User.findOne({email});
    if(!exists){
      const passwordHash=await bcrypt.hash(process.env.ADMIN_PASSWORD,12);
      await User.create({fullName:process.env.ADMIN_NAME||'مدير المنصة',email,passwordHash,accountType:'admin',status:'approved',approvedAt:new Date()});
      console.log('Initial admin account created.');
    }
  }
  app.listen(PORT,'0.0.0.0',()=>console.log(`Server listening on ${PORT}`));
}
start().catch(err=>{console.error('Startup failed:',err);process.exit(1);});

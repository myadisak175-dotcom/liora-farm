# Liora Farm · Modular PBR

[เปิดโมเดลบ้านบนมือถือ](https://myadisak175-dotcom.github.io/liora-farm/liora-modular-pbr/) · [ปรับผิว PBR](https://myadisak175-dotcom.github.io/liora-farm/liora-modular-pbr/?edit=1&view=plaster) · [ดูซุ้มหิน](https://myadisak175-dotcom.github.io/liora-farm/liora-modular-pbr/?view=arch)

หากดาวน์โหลดชุดซอร์ส ZIP ให้รัน `npm run models` ก่อนเปิดเว็บเพื่อสร้างไฟล์ GLB และใช้ `npm run textures` หากต้องการไฟล์ PNG แยก

โปรเจกต์บ้านไม้ฐานหินแยกจากเกมหลัก เปิดดูได้จากโทรศัพท์ เลือกเปรียบเทียบบ้านแบบ Low Poly และแบบละเอียดได้

![บ้านโครงไม้](dist/LowPoly.jpg)
![รายละเอียดของผนัง](dist/Liora-Stone.jpg)

หน้า GitHub Pages จะรวมไฟล์ ZIP เมื่อแตะดาวน์โหลดเท่านั้น ถ้าเปิดบนเครื่องและต้องการใช้ปุ่ม ZIP ให้รัน `python3 -m http.server 8080` จากโฟลเดอร์โปรเจกต์แล้วเปิด http://localhost:8080/ เพื่อให้เว็บอ่านไฟล์ต้นฉบับได้ด้วย สามารถใช้ `sh export.sh` เพื่อสร้าง ZIP บนเครื่องได้โดยตรง

## เปิดดู

ใช้คำสั่ง `npm start` แล้วเปิด http://localhost:8080 หรือให้เว็บเซิร์ฟเวอร์เปิดโฟลเดอร์ `dist` โดยตรง

- หน้าแสดงผลอยู่ใน `dist/index.html` และ `dist/viewer.js` ใช้ Three.js r170 ที่รวมไว้ใน `dist/lib`
- บ้าน Low Poly มี 10,675 สามเหลี่ยม ส่วนรุ่นรายละเอียดสูงมี 90,473 สามเหลี่ยม
- ชิ้นส่วนประกอบ 18 แบบอยู่ใน `dist/Modules` และผิวหินอยู่ใน `dist/Stone-PBR`
- อ่านวิธีต่อชิ้นส่วนใน [คู่มือภาษาไทย](README-TH.txt)

## แก้ไขโมเดล

แก้โครงและผนังใน `src/walls.mjs` หรือหลังคาใน `src/roof.mjs` แล้วใช้ `npm run models` ด้วย Node.js 22 ขึ้นไป
ไฟล์ `src/work/old.glb` เป็นต้นฉบับสำหรับรักษาตำแหน่งจุดต่อของรุ่นละเอียด

หากแก้ภาพต้นทางขนาด 1,254 × 1,254 ใน `src/art` ให้ใช้ `npm run textures` ซึ่งต้องใช้ ImageMagick ที่มีคำสั่ง `convert` แล้วตามด้วย `npm run models`

## ปรับ PBR และ Parallax

เปิด `/?edit=1&part=roof` สำหรับหลังคา `/?edit=1&part=chimney` สำหรับปล่องไฟ หรือ `/?edit=1&part=stone` สำหรับผนัง
เพิ่ม `&model=detail` สำหรับบ้านรุ่นละเอียด เลื่อนความลึกไปที่ 0 เพื่อปิด Parallax ของวัสดุนั้น
ภาพต้นทางกระเบื้องและอิฐใช้ `src/art/terracotta.png` ขนาด 1,774 × 887
ทดสอบหลังสร้างโมเดลด้วย `node test.mjs`

![หลังคาและปล่องไฟ](dist/Roof.jpg)

เวอร์ชัน WebGL 2 ใช้ Parallax Occlusion Mapping สูงสุด 8 ขั้น ผสมผลตรงจุดตัดและลดความลึกเมื่ออยู่ไกล
แผงปรับความนูนเปลี่ยน normal map ส่วนความลึกเปลี่ยนตำแหน่งอ่านพื้นผิวตามมุมกล้อง
โหมด 2D ใช้ภาพวัสดุจริงจาก GLB และจำลองมุมเมื่อผู้ใช้ลากซ้ายขวา
ดาวน์โหลด GLB เพื่อเก็บ PBR พร้อม height map และค่าความลึกใน extras ดูวิธีใช้ shader ใน README-TH.txt


มุมชายคา

เปิด /?view=eaves หรือกด “ชายคา” เพื่อดูจากความสูง 1.65 เมตร
เพิ่มลอนจริง 70 ชิ้นที่ขอบล่างและครอบสัน 22 ปล้อง รวมขอบจั่วและรางรอบหน้าต่างหลังคา
รุ่น Low Poly ยังใช้ 10 เมชและผิว PBR บนพื้นลาด ปรับความยาวลายตามแนวลาดได้
ความกว้างกระเบื้องคงที่ 33.6 ซม. เพื่อให้ลายตรงกับลอนจริงทั้งในเว็บและ GLB ที่ส่งออก

![มุมเดิมก่อนปรับด้านบนและหลังเพิ่มลอนด้านล่าง](dist/EavesCompare.jpg)

## โครงไม้

เปิด `/?view=wood` หรือ `/?edit=1&part=wood` เพื่อปรับสี เสี้ยนไม้ ความหยาบ และความลึก
ไฟล์ `src/timber.mjs` จัดรอยต่อกับแนว UV ทั้งสองรุ่น ส่วน `src/timber-maps.mjs` สร้างแผนที่จาก `src/art/timber.png`
บ้านรุ่น Low Poly ใช้วัสดุ Timber_PBR ร่วมกันทั้งโครงไม้และชายคา
กด “18 โมดูล” ในหน้าแสดงผลเพื่อดาวน์โหลดชุดโมเดล และดูจุดประกอบใน README-TH.txt

![ลายไม้และข้อต่อใต้ชายคา](dist/Wood.jpg)

## หินตกแต่ง

เปิด `/?view=arch` เพื่อดูซุ้ม หรือ `/?view=corner` เพื่อดูเสามุม แล้วกดปรับผิว PBR
แท็บหินตกแต่งใช้ CutStone_PBR ร่วมกันทั้งห้าชิ้นส่วน เลือกปรับผิวหินสำหรับผนังแยกได้
ภาพต้นทางอยู่ใน `src/art/limestone-cut.jpg` สร้างแผ่นลาย 2K ด้วย `cd src && node ashlar-maps.mjs`
ตำแหน่ง UV อยู่ใน `src/ashlar-layout.mjs` และรูปทรงอยู่ใน `src/ashlar.mjs`
เมื่อสร้าง PNG แล้ว รัน `sh export.sh` จากรากโปรเจกต์เพื่อสร้าง CutStone-2K.zip ด้วย

![ซุ้ม](dist/Arch.jpg)
![เสามุม](dist/Corner.jpg)

## ปูนฉาบและความเก่า

เปิด `/?view=plaster&edit=1` แล้วเลือกสีปูนและสภาพบ้าน ระบบใช้ UV ของผนังทั้งห้าประเภทและไม่เพิ่มสามเหลี่ยม
ค่าเริ่มต้น 50% เก็บใน GLB และภาพที่ 0% กับ 100% อยู่ใน `dist/LimeFresh.jpg` กับ `dist/LimeAbandoned.jpg`
เมื่อต้องการสร้างผิวใหม่ ให้รัน `cd src && node lime-maps.mjs` ด้วย ImageMagick แล้วกลับไปรัน `npm run models` และ `sh export.sh` ที่รากโปรเจกต์
การส่งออกจะฝังสีและภาพปูนที่เลือกไว้ใน GLB รายละเอียดการปรับผิวอยู่ใน README-TH.txt

![จากซ้ายไปขวา บ้านใหม่ บ้านเก่า และบ้านร้าง](dist/PlasterCompare.jpg)

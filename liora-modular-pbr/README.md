# Liora Farm · Modular PBR

[ชุดต่อบ้าน V2 · 123 ชิ้นและบ้าน 6 ทรง](https://myadisak175-dotcom.github.io/liora-farm/liora-modular-pbr/dist/kit.html) · [คู่มือจุดต่อและขนาด](KIT-TH.md)

[ทางเชื่อม 6 แบบ](https://myadisak175-dotcom.github.io/liora-farm/liora-modular-pbr/dist/kit.html?link=archway) · [ระเบียงมีหลังคา](https://myadisak175-dotcom.github.io/liora-farm/liora-modular-pbr/dist/kit.html?link=loggia&solo=1)

![สะพานไม้ ระเบียง และซุ้มหิน](dist/KitLinks.jpg)

[หลังคาตัว L](https://myadisak175-dotcom.github.io/liora-farm/liora-modular-pbr/dist/kit.html?part=manor) · [หลังคาตัว T](https://myadisak175-dotcom.github.io/liora-farm/liora-modular-pbr/dist/kit.html?part=inn) · [ชิ้นต่อหลังคา 11 แบบ](https://myadisak175-dotcom.github.io/liora-farm/liora-modular-pbr/dist/kit.html?part=cap)

[ครอบตะเข้สันเฉียงปลายเชิด](https://myadisak175-dotcom.github.io/liora-farm/liora-modular-pbr/dist/kit.html?part=hipCap) · [ลองดูบนบ้านปั้นหยา](https://myadisak175-dotcom.github.io/liora-farm/liora-modular-pbr/dist/kit.html?house=hip)

![ครอบสันเฉียงดินเผาปลายเชิด](dist/KitHipCap.jpg)

![รางตะเข้ด้านในตัว L และ T](dist/KitValleys.jpg)

[เปิดโครงบ้านพ่อค้า](https://myadisak175-dotcom.github.io/liora-farm/liora-modular-pbr/dist/kit.html?house=merchant&stage=frame) · [ดูตงพื้นบ้านตัว L](https://myadisak175-dotcom.github.io/liora-farm/liora-modular-pbr/dist/kit.html?house=manor&stage=joists)

![ฐานตง พื้นไม้ โครงบ้าน และหลังคาของบ้านพ่อค้า](dist/KitFrame.jpg)

[ลองสลับประตูและหน้าต่าง](https://myadisak175-dotcom.github.io/liora-farm/liora-modular-pbr/dist/kit.html?house=inn&door=dutchDoor&window=boxBay&finish=sage&night=1)

![ประตูแปดแบบ](dist/KitDoors.jpg)
![หน้าต่างแปดแบบ](dist/KitWindows.jpg)
![บานเกล็ด วงกบ และของตกแต่ง](dist/KitTrim.jpg)

![บ้านพ่อค้าพร้อมหลังคาจั่วต่อช่วง](dist/KitMerchant.jpg)

![โรงเตี๊ยมตัว T จากชุดบ้าน V2](dist/KitInn.jpg)

[เปิดโมเดลบ้านบนมือถือ](https://myadisak175-dotcom.github.io/liora-farm/liora-modular-pbr/) · [ปรับผิว PBR](https://myadisak175-dotcom.github.io/liora-farm/liora-modular-pbr/?edit=1&view=plaster) · [ดูซุ้มหิน](https://myadisak175-dotcom.github.io/liora-farm/liora-modular-pbr/?view=arch)

หากดาวน์โหลดชุดซอร์ส ZIP ให้รัน `npm run models` ก่อนเปิดเว็บเพื่อสร้างไฟล์ GLB และใช้ `npm run textures` หากต้องการไฟล์ PNG แยก

โปรเจกต์บ้านไม้ฐานหินแยกจากเกมหลัก เปิดดูได้จากโทรศัพท์ เลือกเปรียบเทียบบ้านแบบ Low Poly และแบบละเอียดได้

![บ้านโครงไม้](dist/LowPoly.jpg)
![รายละเอียดของผนัง](dist/Liora-Stone.jpg)

หน้า GitHub Pages จะรวมไฟล์ ZIP เมื่อแตะดาวน์โหลดเท่านั้น ถ้าเปิดบนเครื่องและต้องการใช้ปุ่ม ZIP ให้รัน `python3 -m http.server 8080` จากโฟลเดอร์โปรเจกต์แล้วเปิด http://localhost:8080/ เพื่อให้เว็บอ่านไฟล์ต้นฉบับได้ด้วย สามารถใช้ `sh export.sh` เพื่อสร้าง ZIP บนเครื่องได้โดยตรง

## ปล่องหินปากเดี่ยว

[ดูปล่องบนหลังคา](https://myadisak175-dotcom.github.io/liora-farm/liora-modular-pbr/dist/?view=chimney) · [ดูรุ่นละเอียด](https://myadisak175-dotcom.github.io/liora-farm/liora-modular-pbr/dist/?view=chimney&model=detail)

![ขอบหินมนและปากปล่อง](dist/DetailKiln.jpg)

โมดูล `chimney.glb` ใช้คู่กับ `roof.glb` ในชุด Low Poly วางที่ X = −2.90, Y = 3.61, Z = 0.85 เมตรจากจุดอ้างอิงหลังคา โดย +Z หันลงตามลาดกระเบื้อง ถ้าใช้จุดอ้างอิงบ้านให้ใช้ Y = 9.55 แทน บ้านสำเร็จรูปทั้งสองรุ่นติดตั้งปล่องแล้ว

ฐานก่อด้วยหินแปดก้อนเรียงสี่ระดับตามความลาดของหลังคา ยื่นจากผิวปล่องข้างละ 6 ซม. และใช้วัสดุเดียวกับตัวปล่อง

แก้ทรงที่ `src/chimney.mjs` ทั้งสองรุ่นใช้ภาพผิวหินชุดเดียวกับซุ้มประตู ปรับสีและความนูนแยกในแท็บปล่องไฟ ส่วนมอสใช้ค่าร่วมกับหินตกแต่ง

## มอสบนหิน

[ปรับมอสรุ่นเบา](https://myadisak175-dotcom.github.io/liora-farm/liora-modular-pbr/dist/?view=moss&edit=1) · [ปรับมอสรุ่นละเอียด](https://myadisak175-dotcom.github.io/liora-farm/liora-modular-pbr/dist/?view=moss&edit=1&model=detail)

![มอสตามร่องหินและขอบซุ้ม](dist/Moss.jpg)

เลือก **ไม่มีมอส**, **บาง ๆ** หรือ **ชื้นจัด** แล้วปรับปริมาณ การกระจาย ความนูน ความชื้น และสี กด **เทียบแบบไม่มีมอส** เพื่อดูผิวเดิมชั่วคราว หรือ **บันทึกในเครื่อง** เพื่อเก็บค่าแยกตามรุ่นบ้าน

มอสใช้ UV เดียวกับ Parallax ของผนังและหินตกแต่ง รวมถึงซุ้ม เสามุม และขอบหน้าต่าง `src/moss-maps.mjs` สร้างแผนที่ 1024 × 1024 สองชุดจาก AO ความสูง ขอบก้อนหิน และลายสุ่มแบบวนซ้ำ ช่อง RGB เก็บตำแหน่งร่อง ระยะลาม และรายละเอียดผิวตามลำดับ

ปุ่ม **ดาวน์โหลด GLB** ฝังมอสใน Base Color, Normal และ ORH ของบ้านทั้งหลัง พร้อมเก็บค่าใน `asset.extras.lioraMoss` ความนูนในหน้าเว็บใช้ Normal ส่วน Parallax ในโปรแกรมอื่นต้องใช้เชดเดอร์ที่อ่านช่องความสูง หากต้องการเก็บแผนที่หินเดิมให้เลือก **ไม่มีมอส** ก่อนดาวน์โหลด ไฟล์ GLB ต้นฉบับและ ZIP 18 โมดูลยังเป็นผิวเดิม

## ประตูและหน้าต่าง

[ปรับบานประตู](https://myadisak175-dotcom.github.io/liora-farm/liora-modular-pbr/?view=door&edit=1) · [ปรับกระจก](https://myadisak175-dotcom.github.io/liora-farm/liora-modular-pbr/?view=window&edit=1)

![ประตูไม้และบานพับ](dist/Entry.jpg)
![หน้าต่างกระจกตะกั่ว](dist/Pane.jpg)

แท็บ **ประตู** ปรับไม้แปดแผ่นใต้ซุ้ม แท็บ **ไม้** ปรับวงกบหน้าต่างและโครงบ้าน ส่วน **กระจก** ปรับผิวกระจกทุกบาน ลายตะแกรงของรุ่น Low Poly อยู่ในแผนที่ผิว รุ่นละเอียดใช้ตะแกรงเดิมบนกระจกเรียบ สีฟ้าที่เปลี่ยนตามมุมเป็นเอฟเฟกต์จำลองของหน้าเว็บ เมื่อเปิด GLB ในโปรแกรมอื่นจะเห็น PBR และลายสีพื้น แสงสะท้อนจะขึ้นกับโปรแกรมนั้น

รัน `cd src && node joinery-maps.mjs` เพื่อสร้างแผนที่จากไม้เดิม แล้วรัน `npm run models` ที่รากชุดบ้านเพื่ออัปเดตทั้งบ้านและชิ้นส่วน ประตูและกระจกใช้ UV คงที่เพื่อรักษาขอบและร่อง

## เปิดดู

ใช้คำสั่ง `npm start` แล้วเปิด http://localhost:8080 หรือให้เว็บเซิร์ฟเวอร์เปิดโฟลเดอร์ `dist` โดยตรง

- หน้าแสดงผลอยู่ใน `dist/index.html` และ `dist/viewer.js` ใช้ Three.js r170 ที่รวมไว้ใน `dist/lib`
- บ้าน Low Poly มี 11,079 สามเหลี่ยม ส่วนรุ่นรายละเอียดสูงมี 77,193 สามเหลี่ยม
- ชิ้นส่วนประกอบ 18 แบบอยู่ใน `dist/Modules` และผิวหินอยู่ใน `dist/Stone-PBR`
- อ่านวิธีต่อชิ้นส่วนใน [คู่มือภาษาไทย](README-TH.txt)

## แก้ไขโมเดล

แก้โครงและผนังใน `src/walls.mjs` หรือหลังคาใน `src/roof.mjs` แล้วใช้ `npm run models` ด้วย Node.js 22 ขึ้นไป
ไฟล์ `src/work/old.glb` เป็นต้นฉบับสำหรับรักษาตำแหน่งจุดต่อของรุ่นละเอียด

หากแก้ภาพต้นทางขนาด 1,254 × 1,254 ใน `src/art` ให้ใช้ `npm run textures` ซึ่งต้องใช้ ImageMagick ที่มีคำสั่ง `convert` แล้วตามด้วย `npm run models`

## ปรับ PBR และ Parallax

เปิด `/?edit=1&part=roof` สำหรับหลังคา `/?edit=1&part=chimney` สำหรับปล่องไฟ หรือ `/?edit=1&part=stone` สำหรับผนัง
เพิ่ม `&model=detail` สำหรับบ้านรุ่นละเอียด เลื่อนความลึกไปที่ 0 เพื่อปิด Parallax ของวัสดุนั้น
ภาพต้นทางกระเบื้องใช้ `src/art/terracotta.png` ขนาด 1,774 × 887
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

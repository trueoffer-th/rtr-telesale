// ช่องทางอินฟลูเอนเซอร์ — ส่งเข้าระบบแยก (ชีท RTR_Infu_Leads) ไม่ส่ง Teams / ไม่นับถอยหลัง
window.APP_CONFIG = Object.assign({}, window.APP_CONFIG, {
  API_URL: 'https://script.google.com/macros/s/AKfycbxU9HcA3yvvOyP1X0qCrY2oi9mm34dHu-A-xl1ew79_f-dPDvPDXTUxstDkO1UZg2mE-g/exec',
  NOTICE: [
    'เจ้าหน้าที่ทรูจะติดต่อกลับเพื่อยืนยันการสมัครโดยเร็วที่สุด ในเวลาทำการ 8:30 น. – 19:30 น.'
  ],
  STATUS_POLL: false,
  STORE_KEY: 'rtr_infu_lead_v1'
});

export const mobileMessage = "اكتب رقم موبايل مصري صحيح من 11 رقم يبدأ بـ 01 مثل 01012345678";
export const cleanMobile = (value = "") => value.replace(/[٠-٩]/g, c => String(c.charCodeAt(0)-0x660)).replace(/(?<=[0-9])[ -]+(?=[0-9])/g, "");
export const validMobile = (value = "", required = false) => (!required && value === "") || /^01[0125][0-9]{8}$/.test(cleanMobile(value));

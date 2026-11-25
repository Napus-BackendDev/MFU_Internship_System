# Error catalogue (auto-generated)

> สร้างอัตโนมัติด้วย `node scripts/generate-error-catalogue.mjs` จากซอร์สโค้ด ห้ามแก้ไฟล์นี้ด้วยมือ
> Generated from source code. Do not edit by hand; re-run the script after adding an error code.

ทุกการกระทำที่เปลี่ยนข้อมูล (สร้าง / แก้ไข / ลบ / ส่ง) จะแสดงแจ้งเตือน: สีเขียวเมื่อสำเร็จ และ **สีแดง** เมื่อผิดพลาด
แจ้งเตือนสีแดงจะบอก **ข้อความที่อ่านเข้าใจได้ + รหัสข้อผิดพลาด + HTTP status + Request ID** เพื่อใช้แจ้งปัญหาและค้นใน log ได้ทันที

รวม **307** รหัส — API 268, Worker 25, Web 14

| ชั้น | สถานะ HTTP | ความหมาย |
| --- | --- | --- |
| API | 400/401/403/404/409/413/422/503 | ส่งกลับให้หน้าเว็บ แล้วแสดงเป็นแจ้งเตือนสีแดง |
| Worker | internal | งานเบื้องหลัง (PDF, อีเมล, นำเข้า/ส่งออก) ล้มเหลว — แสดงเป็นสถานะ "ไม่สำเร็จ" ของงานนั้น |
| Web | client | ตรวจพบในเบราว์เซอร์ก่อนส่งข้อมูล หรือบั๊กในหน้าเว็บที่ระบบจับได้อัตโนมัติ |

## API (268)

| รหัส (Code) | HTTP | โมดูล | ข้อความที่ผู้ใช้เห็น | English | ตำแหน่งในโค้ด |
| --- | --- | --- | --- | --- | --- |
| `ACADEMIC_REFERENCE_ARCHIVE_GUARD_UNAVAILABLE` | 503 | academic | ระบบขัดข้องชั่วคราว กรุณาลองใหม่อีกครั้ง |  | `apps/api/src/academic/academic.service.ts:352`<br>`apps/api/src/academic/academic.service.ts:543` |
| `ACADEMIC_TERM_ARCHIVE_GUARD_UNAVAILABLE` | 503 | academic | ระบบขัดข้องชั่วคราว กรุณาลองใหม่อีกครั้ง |  | `apps/api/src/academic/academic.service.ts:1000` |
| `ACADEMIC_TERM_CHANGED` | 409 | academic | ข้อมูลขัดแย้งกับรายการที่มีอยู่แล้ว กรุณาตรวจสอบแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 409) |  | `apps/api/src/academic/academic.service.ts:1046`<br>`apps/api/src/evaluations/evaluations.service.ts:973` +2 |
| `ACADEMIC_TERM_CREATE_FAILED` | 409 | academic | ข้อมูลขัดแย้งกับรายการที่มีอยู่แล้ว กรุณาตรวจสอบแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 409) |  | `apps/api/src/academic/academic.service.ts:950` |
| `ACADEMIC_TERM_DATE_RANGE_INVALID` | 422 | academic | ข้อมูลไม่ผ่านการตรวจสอบ กรุณาแก้ไขแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 422) |  | `apps/api/src/academic/academic.service.ts:984` |
| `ACADEMIC_TERM_HAS_OPEN_WORK` | 409 | academic | ข้อมูลขัดแย้งกับรายการที่มีอยู่แล้ว กรุณาตรวจสอบแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 409) |  | `apps/api/src/academic/academic.service.ts:1019` |
| `ACADEMIC_TERM_SCOPE_UNAVAILABLE` | 503 | academic | ระบบขัดข้องชั่วคราว กรุณาลองใหม่อีกครั้ง |  | `apps/api/src/academic/academic.service.ts:877`<br>`apps/api/src/academic/academic.service.ts:890` +1 |
| `COURSE_ARCHIVE_REQUIRES_MIGRATION` | 409 | academic | ข้อมูลขัดแย้งกับรายการที่มีอยู่แล้ว กรุณาตรวจสอบแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 409) |  | `apps/api/src/academic/academic.service.ts:755`<br>`apps/api/src/academic/academic.service.ts:761` |
| `COURSE_CREATE_FAILED` | 409 | academic | ข้อมูลขัดแย้งกับรายการที่มีอยู่แล้ว กรุณาตรวจสอบแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 409) |  | `apps/api/src/academic/academic.service.ts:688` |
| `COURSE_HAS_OPEN_WORK` | 409 | academic | ข้อมูลขัดแย้งกับรายการที่มีอยู่แล้ว กรุณาตรวจสอบแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 409) |  | `apps/api/src/academic/academic.service.ts:778` |
| `COURSE_PROGRAM_CHANGE_REQUIRES_MIGRATION` | 409 | academic | ข้อมูลขัดแย้งกับรายการที่มีอยู่แล้ว กรุณาตรวจสอบแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 409) |  | `apps/api/src/academic/academic.service.ts:733` |
| `PERMISSION_DENIED` | 403 | academic | คุณไม่มีสิทธิ์ดำเนินการนี้ | You do not have permission to do this. | `apps/api/src/academic/academic.service.ts:165`<br>`apps/api/src/audit/audit.service.ts:123` +31 |
| `PROGRAM_CHANGED` | 409 | academic | ข้อมูลขัดแย้งกับรายการที่มีอยู่แล้ว กรุณาตรวจสอบแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 409) |  | `apps/api/src/academic/academic-reference-lock.ts:122`<br>`apps/api/src/academic/academic.service.ts:594` |
| `PROGRAM_CREATE_FAILED` | 409 | academic | ข้อมูลขัดแย้งกับรายการที่มีอยู่แล้ว กรุณาตรวจสอบแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 409) |  | `apps/api/src/academic/academic.service.ts:498` |
| `PROGRAM_HAS_OPEN_WORK` | 409 | academic | ข้อมูลขัดแย้งกับรายการที่มีอยู่แล้ว กรุณาตรวจสอบแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 409) |  | `apps/api/src/academic/academic.service.ts:561` |
| `PROGRAM_REFERENCE_INVALID` | 422 | academic | ข้อมูลไม่ผ่านการตรวจสอบ กรุณาแก้ไขแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 422) |  | `apps/api/src/academic/academic-reference-lock.ts:25`<br>`apps/api/src/members/members.service.ts:1998` |
| `PROGRAM_REFERENCE_NOT_FOUND` | 422 | academic | ข้อมูลไม่ผ่านการตรวจสอบ กรุณาแก้ไขแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 422) |  | `apps/api/src/academic/academic-reference-lock.ts:39`<br>`apps/api/src/academic/academic-reference-lock.ts:101` +1 |
| `PROGRAM_REFERENCES_INVALID` | 422 | academic | ข้อมูลไม่ผ่านการตรวจสอบ กรุณาแก้ไขแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 422) |  | `apps/api/src/academic/academic.service.ts:213` |
| `PROGRAM_REFERENCES_NOT_FOUND` | 422 | academic | ข้อมูลไม่ผ่านการตรวจสอบ กรุณาแก้ไขแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 422) |  | `apps/api/src/academic/academic.service.ts:225` |
| `PROGRAM_SCHOOL_CHANGE_REQUIRES_MIGRATION` | 422 | academic | ข้อมูลไม่ผ่านการตรวจสอบ กรุณาแก้ไขแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 422) |  | `apps/api/src/academic/academic.service.ts:530` |
| `PROGRAM_SCHOOL_MISMATCH` | 422 | academic | ข้อมูลไม่ผ่านการตรวจสอบ กรุณาแก้ไขแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 422) |  | `apps/api/src/academic/academic-reference-lock.ts:48`<br>`apps/api/src/members/members.service.ts:2034` |
| `RESOURCE_NOT_FOUND` | 404 | academic | ไม่พบข้อมูลที่ต้องการ อาจถูกลบหรือย้ายไปแล้ว | The item was not found. It may have been deleted or moved. | `apps/api/src/academic/academic.service.ts:177`<br>`apps/api/src/academic/academic.service.ts:342` +87 |
| `SCHOOL_CHANGED` | 409 | academic | ข้อมูลขัดแย้งกับรายการที่มีอยู่แล้ว กรุณาตรวจสอบแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 409) |  | `apps/api/src/academic/academic-reference-lock.ts:86`<br>`apps/api/src/academic/academic.service.ts:419` |
| `SCHOOL_CREATE_FAILED` | 409 | academic | ข้อมูลขัดแย้งกับรายการที่มีอยู่แล้ว กรุณาตรวจสอบแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 409) |  | `apps/api/src/academic/academic.service.ts:321` |
| `SCHOOL_HAS_ACTIVE_PROGRAMS` | 409 | academic | ข้อมูลขัดแย้งกับรายการที่มีอยู่แล้ว กรุณาตรวจสอบแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 409) |  | `apps/api/src/academic/academic.service.ts:361` |
| `SCHOOL_HAS_OPEN_WORK` | 409 | academic | ข้อมูลขัดแย้งกับรายการที่มีอยู่แล้ว กรุณาตรวจสอบแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 409) |  | `apps/api/src/academic/academic.service.ts:395` |
| `SCHOOL_REFERENCE_INVALID` | 422 | academic | ข้อมูลไม่ผ่านการตรวจสอบ กรุณาแก้ไขแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 422) |  | `apps/api/src/academic/academic-reference-lock.ts:57`<br>`apps/api/src/academic/academic.service.ts:188` +1 |
| `SCHOOL_REFERENCE_NOT_FOUND` | 422 | academic | ข้อมูลไม่ผ่านการตรวจสอบ กรุณาแก้ไขแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 422) |  | `apps/api/src/academic/academic-reference-lock.ts:70`<br>`apps/api/src/academic/academic.service.ts:197` +1 |
| `AUDIT_SCOPE_INDEX_CONFIRMATION_REQUIRES_APPLY` | internal | audit | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/api/src/audit/audit-index-migration.ts:62`<br>`apps/api/src/scripts/migrate-audit-scope-indexes.ts:26` |
| `AUDIT_SCOPE_INDEX_DATABASE_CONFIRMATION_REQUIRED` | internal | audit | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/api/src/audit/audit-index-migration.ts:59`<br>`apps/api/src/scripts/migrate-audit-scope-indexes.ts:29` |
| `AUDIT_SCOPE_INDEX_DATABASE_UNAVAILABLE` | internal | audit | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/api/src/audit/audit-index-migration.ts:57` |
| `AUDIT_SCOPE_INDEX_NAME_CONFLICT` | internal | audit | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/api/src/audit/audit-index-migration.ts:100` |
| `AUTHENTICATION_REQUIRED` | 401 | audit | เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่ (ข้อความทั่วไปตาม HTTP 401) |  | `apps/api/src/audit/audit.controller.ts:37`<br>`apps/api/src/auth/access.guard.ts:69` +12 |
| `ACCOUNT_INACTIVE` | 401 | auth | เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่ (ข้อความทั่วไปตาม HTTP 401) |  | `apps/api/src/auth/users.service.ts:140`<br>`apps/api/src/auth/users.service.ts:290` |
| `ACCOUNT_LINK_REQUIRED` | 401 | auth | เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่ (ข้อความทั่วไปตาม HTTP 401) |  | `apps/api/src/auth/users.service.ts:108`<br>`apps/api/src/auth/users.service.ts:137` |
| `CSRF_VALIDATION_FAILED` | 403 | auth | คุณไม่มีสิทธิ์ดำเนินการนี้ (ข้อความทั่วไปตาม HTTP 403) |  | `apps/api/src/auth/csrf.guard.ts:31` |
| `DEV_STUDENT_NOT_FOUND` | 404 | auth | ไม่พบข้อมูลที่ต้องการ (ข้อความทั่วไปตาม HTTP 404) |  | `apps/api/src/auth/dev-auth.controller.ts:127` |
| `IDEMPOTENCY_KEY_REUSED` | 409 | auth | คำขอนี้ถูกใช้ไปแล้วด้วยข้อมูลอื่น กรุณาลองใหม่ | This request was already used with different data. Please try again. | `apps/api/src/auth/users.service.ts:181`<br>`apps/api/src/correspondence/campaign.service.ts:287` +16 |
| `OIDC_CALLBACK_INVALID` | 401 | auth | เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่ (ข้อความทั่วไปตาม HTTP 401) |  | `apps/api/src/auth/auth.controller.ts:50`<br>`apps/api/src/auth/oidc.service.ts:89` |
| `OIDC_CLAIMS_INVALID` | 401 | auth | เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่ (ข้อความทั่วไปตาม HTTP 401) |  | `apps/api/src/auth/oidc.service.ts:106` |
| `OIDC_IDENTITY_ALREADY_LINKED` | 409 | auth | ข้อมูลขัดแย้งกับรายการที่มีอยู่แล้ว กรุณาตรวจสอบแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 409) |  | `apps/api/src/auth/users.service.ts:249` |
| `OIDC_IDENTITY_INDEX_CONFIRMATION_REQUIRES_APPLY` | internal | auth | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/api/src/auth/oidc-identity-index-migration.ts:118`<br>`apps/api/src/scripts/migrate-oidc-identity-index.ts:31` |
| `OIDC_IDENTITY_INDEX_CONFLICT` | internal | auth | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/api/src/auth/oidc-identity-index-migration.ts:253` |
| `OIDC_IDENTITY_INDEX_DATABASE_CONFIRMATION_REQUIRED` | internal | auth | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/api/src/auth/oidc-identity-index-migration.ts:115`<br>`apps/api/src/scripts/migrate-oidc-identity-index.ts:34` |
| `OIDC_IDENTITY_INDEX_DATABASE_UNAVAILABLE` | internal | auth | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/api/src/auth/oidc-identity-index-migration.ts:113` |
| `OIDC_ISSUER_UNAVAILABLE` | 503 | auth | ระบบขัดข้องชั่วคราว กรุณาลองใหม่อีกครั้ง |  | `apps/api/src/auth/oidc.service.ts:163` |
| `OIDC_LEGACY_SUBJECT_INDEX_CONFLICT` | internal | auth | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/api/src/auth/oidc-identity-index-migration.ts:256` |
| `OIDC_LEGACY_SUBJECT_INDEX_NAME_UNAVAILABLE` | internal | auth | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/api/src/auth/oidc-identity-index-migration.ts:275` |
| `OIDC_NOT_CONFIGURED` | 503 | auth | ระบบขัดข้องชั่วคราว กรุณาลองใหม่อีกครั้ง |  | `apps/api/src/auth/auth.controller.ts:56`<br>`apps/api/src/auth/oidc.service.ts:141` +1 |
| `RATE_LIMITED` | — | auth | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/api/src/auth/auth-rate-limit.guard.ts:61`<br>`apps/api/src/documents/document-generation-rate-limit.guard.ts:70` |
| `RATE_LIMITER_UNAVAILABLE` | 503 | auth | ระบบขัดข้องชั่วคราว กรุณาลองใหม่อีกครั้ง |  | `apps/api/src/auth/auth-rate-limit.guard.ts:45`<br>`apps/api/src/documents/document-generation-rate-limit.guard.ts:54` |
| `ROLE_ASSIGNMENT_SCOPE_ADMIN_REQUIRED` | 409 | auth | ข้อมูลขัดแย้งกับรายการที่มีอยู่แล้ว กรุณาตรวจสอบแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 409) |  | `apps/api/src/auth/users.service.ts:895` |
| `ROLE_NOT_ASSIGNED` | 401 | auth | เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่ (ข้อความทั่วไปตาม HTTP 401) |  | `apps/api/src/auth/users.service.ts:145` |
| `ROLE_REVOKED` | 401 | auth | เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่ (ข้อความทั่วไปตาม HTTP 401) |  | `apps/api/src/auth/users.service.ts:294` |
| `STUDENT_ACCOUNT_EXISTS` | 409 | auth | ข้อมูลขัดแย้งกับรายการที่มีอยู่แล้ว กรุณาตรวจสอบแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 409) |  | `apps/api/src/auth/users.service.ts:617` |
| `STUDENT_EMAIL_MISMATCH` | 422 | auth | ข้อมูลไม่ผ่านการตรวจสอบ กรุณาแก้ไขแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 422) |  | `apps/api/src/auth/users.service.ts:437`<br>`apps/api/src/auth/users.service.ts:571` +2 |
| `STUDENT_LINK_MANAGED_BY_ADMIN` | 409 | auth | ข้อมูลขัดแย้งกับรายการที่มีอยู่แล้ว กรุณาตรวจสอบแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 409) |  | `apps/api/src/auth/users.service.ts:589` |
| `STUDENT_LINK_REQUIRED` | 422 | auth | ข้อมูลไม่ผ่านการตรวจสอบ กรุณาแก้ไขแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 422) |  | `apps/api/src/auth/users.service.ts:424`<br>`apps/api/src/auth/users.service.ts:647` |
| `STUDENT_LINK_ROLE_MISMATCH` | 422 | auth | ข้อมูลไม่ผ่านการตรวจสอบ กรุณาแก้ไขแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 422) |  | `apps/api/src/auth/users.service.ts:454`<br>`apps/api/src/auth/users.service.ts:604` |
| `STUDENT_NOT_FOUND` | 404, client | auth | ไม่พบข้อมูลที่ต้องการ (ข้อความทั่วไปตาม HTTP 404) |  | `apps/api/src/auth/users.service.ts:432`<br>`apps/api/src/auth/users.service.ts:596` +3 |
| `STUDENT_SCOPE_MISMATCH` | 422 | auth | ข้อมูลไม่ผ่านการตรวจสอบ กรุณาแก้ไขแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 422) |  | `apps/api/src/auth/users.service.ts:447`<br>`apps/api/src/auth/users.service.ts:709` |
| `SYSTEM_ADMIN_INVARIANT_UNAVAILABLE` | 503 | auth | ระบบขัดข้องชั่วคราว กรุณาลองใหม่อีกครั้ง |  | `apps/api/src/auth/users.service.ts:835` |
| `SYSTEM_ADMIN_REQUIRED` | 403 | auth | คุณไม่มีสิทธิ์ดำเนินการนี้ (ข้อความทั่วไปตาม HTTP 403) |  | `apps/api/src/auth/oidc.service.ts:129`<br>`apps/api/src/auth/users.service.ts:155` |
| `SYSTEM_ADMIN_TRANSFER_REQUIRED` | 409 | auth | ข้อมูลขัดแย้งกับรายการที่มีอยู่แล้ว กรุณาตรวจสอบแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 409) |  | `apps/api/src/auth/users.service.ts:853` |
| `USER_EMAIL_EXISTS` | 409 | auth | อีเมลนี้มีผู้ใช้งานอยู่แล้ว กรุณาใช้อีเมลอื่น | This email already belongs to a user. Please use another email. | `apps/api/src/auth/users.service.ts:116`<br>`apps/api/src/auth/users.service.ts:476` +1 |
| `USER_NOT_FOUND` | 404 | auth | ไม่พบข้อมูลที่ต้องการ (ข้อความทั่วไปตาม HTTP 404) |  | `apps/api/src/auth/users.service.ts:177` |
| `USER_NOT_LINKABLE` | 409 | auth | ข้อมูลขัดแย้งกับรายการที่มีอยู่แล้ว กรุณาตรวจสอบแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 409) |  | `apps/api/src/auth/users.service.ts:196`<br>`apps/api/src/auth/users.service.ts:223` |
| `ACTIVE_EVALUATOR_REQUIRED` | 422 | correspondence | ข้อมูลไม่ผ่านการตรวจสอบ กรุณาแก้ไขแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 422) |  | `apps/api/src/correspondence/campaign.service.ts:363`<br>`apps/api/src/correspondence/campaign.service.ts:432` +1 |
| `ACTIVE_INVITATION_REQUIRED` | 409 | correspondence | ข้อมูลขัดแย้งกับรายการที่มีอยู่แล้ว กรุณาตรวจสอบแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 409) |  | `apps/api/src/correspondence/campaign.service.ts:372`<br>`apps/api/src/correspondence/campaign.service.ts:2133` |
| `ASSIGNMENT_CREATE_FAILED` | 409 | correspondence | ข้อมูลขัดแย้งกับรายการที่มีอยู่แล้ว กรุณาตรวจสอบแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 409) |  | `apps/api/src/correspondence/campaign.service.ts:1323`<br>`apps/api/src/evaluations/evaluations.service.ts:2088` |
| `ASSIGNMENT_NOT_EDITABLE` | 409 | correspondence | ข้อมูลขัดแย้งกับรายการที่มีอยู่แล้ว กรุณาตรวจสอบแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 409) |  | `apps/api/src/correspondence/campaign.service.ts:424`<br>`apps/api/src/correspondence/campaign.service.ts:845` +8 |
| `ASSIGNMENT_NOT_FOUND` | — | correspondence | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/api/src/correspondence/campaign.service.ts:263` |
| `CAMPAIGN_NOT_FOUND` | 404, internal | correspondence | ไม่พบข้อมูลที่ต้องการ (ข้อความทั่วไปตาม HTTP 404) |  | `apps/api/src/correspondence/campaign.service.ts:1866`<br>`apps/worker/src/runtime/email.processor.ts:569` |
| `CAMPAIGN_PREVIEW_INVALID` | 422 | correspondence | ข้อมูลไม่ผ่านการตรวจสอบ กรุณาแก้ไขแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 422) |  | `apps/api/src/correspondence/campaign.service.ts:303`<br>`apps/api/src/correspondence/campaign.service.ts:380` |
| `CAMPAIGN_RECONCILIATION_CONFLICT` | 409, internal | correspondence | ข้อมูลขัดแย้งกับรายการที่มีอยู่แล้ว กรุณาตรวจสอบแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 409) |  | `apps/api/src/correspondence/campaign.service.ts:1886`<br>`apps/worker/src/runtime/email.processor.ts:603` |
| `CAMPAIGN_RECONCILIATION_REQUIRED` | 409 | correspondence | ข้อมูลขัดแย้งกับรายการที่มีอยู่แล้ว กรุณาตรวจสอบแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 409) |  | `apps/api/src/correspondence/campaign.service.ts:1912` |
| `CAMPAIGN_TARGET_CONFLICT` | 409 | correspondence | ข้อมูลขัดแย้งกับรายการที่มีอยู่แล้ว กรุณาตรวจสอบแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 409) |  | `apps/api/src/correspondence/campaign.service.ts:515` |
| `COMPETENCY_SET_NOT_APPLICABLE` | 422 | correspondence | ข้อมูลไม่ผ่านการตรวจสอบ กรุณาแก้ไขแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 422) |  | `apps/api/src/correspondence/campaign.service.ts:1263`<br>`apps/api/src/evaluations/evaluations.service.ts:944` +3 |
| `COMPETENCY_SET_NOT_FOUND` | 404 | correspondence | ไม่พบข้อมูลที่ต้องการ (ข้อความทั่วไปตาม HTTP 404) |  | `apps/api/src/correspondence/campaign.service.ts:1062` |
| `CYCLE_CLOSED` | 409 | correspondence | ข้อมูลขัดแย้งกับรายการที่มีอยู่แล้ว กรุณาตรวจสอบแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 409) |  | `apps/api/src/correspondence/campaign.service.ts:1979`<br>`apps/api/src/correspondence/campaign.service.ts:2062` +3 |
| `CYCLE_NOT_OPEN` | 409 | correspondence | ข้อมูลขัดแย้งกับรายการที่มีอยู่แล้ว กรุณาตรวจสอบแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 409) |  | `apps/api/src/correspondence/campaign.service.ts:1760`<br>`apps/api/src/correspondence/campaign.service.ts:1780` |
| `DELIVERY_NOT_FOUND` | 404 | correspondence | ไม่พบข้อมูลที่ต้องการ (ข้อความทั่วไปตาม HTTP 404) |  | `apps/api/src/correspondence/campaign.service.ts:2202` |
| `DELIVERY_NOT_RETRYABLE` | 409 | correspondence | ข้อมูลขัดแย้งกับรายการที่มีอยู่แล้ว กรุณาตรวจสอบแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 409) |  | `apps/api/src/correspondence/campaign.service.ts:849` |
| `DELIVERY_RECIPIENT_INVALID` | 409, internal | correspondence | ข้อมูลขัดแย้งกับรายการที่มีอยู่แล้ว กรุณาตรวจสอบแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 409) |  | `apps/api/src/correspondence/campaign.service.ts:2238`<br>`apps/worker/src/runtime/email.processor.ts:328` |
| `DELIVERY_RETRY_NOT_RECORDED` | 409 | correspondence | ข้อมูลขัดแย้งกับรายการที่มีอยู่แล้ว กรุณาตรวจสอบแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 409) |  | `apps/api/src/correspondence/campaign.service.ts:927` |
| `DELIVERY_SOURCES_INVALID` | 409 | correspondence | ข้อมูลขัดแย้งกับรายการที่มีอยู่แล้ว กรุณาตรวจสอบแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 409) |  | `apps/api/src/correspondence/campaign.service.ts:2221` |
| `EMAIL_TEMPLATE_INDEX_CONFIRMATION_REQUIRES_APPLY` | internal | correspondence | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/api/src/correspondence/email-template-index-migration.ts:154`<br>`apps/api/src/scripts/migrate-email-template-indexes.ts:28` |
| `EMAIL_TEMPLATE_INDEX_DATABASE_CONFIRMATION_REQUIRED` | internal | correspondence | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/api/src/correspondence/email-template-index-migration.ts:151`<br>`apps/api/src/scripts/migrate-email-template-indexes.ts:31` |
| `INVALID_TEMPLATE_CODE` | 404 | correspondence | ไม่พบข้อมูลที่ต้องการ (ข้อความทั่วไปตาม HTTP 404) |  | `apps/api/src/correspondence/template.service.ts:410`<br>`apps/api/src/correspondence/template.service.ts:505` |
| `INVITATION_INVALID` | 409, 401 | correspondence | ข้อมูลขัดแย้งกับรายการที่มีอยู่แล้ว กรุณาตรวจสอบแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 409) |  | `apps/api/src/correspondence/campaign.service.ts:859`<br>`apps/api/src/correspondence/invitation.service.ts:43` +3 |
| `INVITATION_OR_ASSIGNMENT_CONFLICT` | 409 | correspondence | ข้อมูลขัดแย้งกับรายการที่มีอยู่แล้ว กรุณาตรวจสอบแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 409) |  | `apps/api/src/correspondence/campaign.service.ts:1422`<br>`apps/api/src/correspondence/campaign.service.ts:2166` |
| `INVITATION_RECONCILIATION_REQUIRED` | 409 | correspondence | ข้อมูลขัดแย้งกับรายการที่มีอยู่แล้ว กรุณาตรวจสอบแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 409) |  | `apps/api/src/correspondence/campaign.service.ts:977`<br>`apps/api/src/correspondence/campaign.service.ts:1544` +1 |
| `INVITATION_REISSUE_CONFLICT` | 409 | correspondence | ข้อมูลขัดแย้งกับรายการที่มีอยู่แล้ว กรุณาตรวจสอบแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 409) |  | `apps/api/src/correspondence/campaign.service.ts:1664` |
| `INVITATION_REISSUE_REQUIRED` | 409 | correspondence | ข้อมูลขัดแย้งกับรายการที่มีอยู่แล้ว กรุณาตรวจสอบแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 409) |  | `apps/api/src/correspondence/campaign.service.ts:2112` |
| `INVITATION_VERSION_CONFLICT` | 409 | correspondence | ข้อมูลขัดแย้งกับรายการที่มีอยู่แล้ว กรุณาตรวจสอบแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 409) |  | `apps/api/src/correspondence/campaign.service.ts:1581` |
| `MONGODB_NOT_CONNECTED` | internal | correspondence | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/api/src/correspondence/email-template-index-migration.ts:74`<br>`apps/api/src/correspondence/email-template-index-migration.ts:82` +3 |
| `PIN_INVALID` | 401 | correspondence | เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่ (ข้อความทั่วไปตาม HTTP 401) |  | `apps/api/src/correspondence/invitation.service.ts:175` |
| `PIN_REQUIRED` | 401 | correspondence | เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่ (ข้อความทั่วไปตาม HTTP 401) |  | `apps/api/src/correspondence/invitation.service.ts:104` |
| `PLACEMENT_NOT_ASSIGNABLE` | 409 | correspondence | ข้อมูลขัดแย้งกับรายการที่มีอยู่แล้ว กรุณาตรวจสอบแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 409) |  | `apps/api/src/correspondence/campaign.service.ts:1211`<br>`apps/api/src/correspondence/campaign.service.ts:1288` +2 |
| `PUBLIC_WEB_URL_NOT_CONFIGURED` | 503 | correspondence | ระบบขัดข้องชั่วคราว กรุณาลองใหม่อีกครั้ง |  | `apps/api/src/correspondence/campaign.service.ts:1808` |
| `PUBLISHED_TEMPLATE_REQUIRED` | 422 | correspondence | ข้อมูลไม่ผ่านการตรวจสอบ กรุณาแก้ไขแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 422) |  | `apps/api/src/correspondence/campaign.service.ts:1741`<br>`apps/api/src/documents/documents.service.ts:987` |
| `PUBLISHED_VERSION_IMMUTABLE` | 409 | correspondence | ฉบับที่เผยแพร่แล้วแก้ไขไม่ได้ กรุณาโหลดแม่แบบใหม่แล้วบันทึกเป็น Draft | A published version cannot be edited. Reload the template and save it as a draft. | `apps/api/src/correspondence/template.service.ts:249`<br>`apps/api/src/documents/documents.service.ts:867` +2 |
| `PUBLISHED_VERSION_REQUIRED` | 422, 409 | correspondence | แม่แบบนี้ยังไม่มีฉบับที่เผยแพร่ กรุณาบันทึกและเผยแพร่ก่อนเปิดใช้งาน | This template has no published version yet. Save and publish it before activating. | `apps/api/src/correspondence/campaign.service.ts:1075`<br>`apps/api/src/documents/documents.service.ts:581` +4 |
| `SYSTEM_TEMPLATE_VERSION_CONFLICT` | 409 | correspondence | ข้อมูลขัดแย้งกับรายการที่มีอยู่แล้ว กรุณาตรวจสอบแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 409) |  | `apps/api/src/correspondence/template.service.ts:398`<br>`apps/api/src/correspondence/template.service.ts:479` |
| `TEMPLATE_CODE_ALREADY_EXISTS` | 409 | correspondence | รหัสแม่แบบนี้มีอยู่แล้ว กรุณาใช้รหัสอื่น | This template code already exists. Please use another code. | `apps/api/src/correspondence/template.service.ts:239`<br>`apps/api/src/documents/documents.service.ts:545` |
| `TEMPLATE_CREATE_FAILED` | 409 | correspondence | ข้อมูลขัดแย้งกับรายการที่มีอยู่แล้ว กรุณาตรวจสอบแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 409) |  | `apps/api/src/correspondence/template.service.ts:204`<br>`apps/api/src/correspondence/template.service.ts:227` +4 |
| `UNKNOWN_TEMPLATE_PLACEHOLDER` | 422, internal | correspondence | ข้อมูลไม่ผ่านการตรวจสอบ กรุณาแก้ไขแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 422) |  | `apps/api/src/correspondence/template.service.ts:261`<br>`apps/api/src/correspondence/template.service.ts:424` +2 |
| `VERSION_CONFLICT` | 409 | correspondence | ข้อมูลถูกแก้ไขโดยผู้อื่นก่อนหน้านี้ กรุณารีเฟรชแล้วลองใหม่ | Someone else changed this data. Please refresh and try again. | `apps/api/src/correspondence/template.service.ts:279`<br>`apps/api/src/documents/documents.service.ts:777` +8 |
| `VERSION_CREATE_FAILED` | 409 | correspondence | ข้อมูลขัดแย้งกับรายการที่มีอยู่แล้ว กรุณาตรวจสอบแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 409) |  | `apps/api/src/correspondence/template.service.ts:222`<br>`apps/api/src/correspondence/template.service.ts:380` +6 |
| `AUDIT_UNAVAILABLE` | 503 | documents | ระบบขัดข้องชั่วคราว กรุณาลองใหม่อีกครั้ง |  | `apps/api/src/documents/documents.service.ts:1384` |
| `DOCUMENT_ASSET_CONTENT_INVALID` | 422 | documents | ไฟล์รูปไม่ถูกต้อง รองรับรูปขนาดไม่เกิน 4096 × 4096 พิกเซล | The image file is invalid. Images up to 4096 × 4096 pixels are supported. | `apps/api/src/documents/documents.service.ts:214`<br>`apps/api/src/documents/font-metadata.ts:21` +1 |
| `DOCUMENT_ASSET_EMPTY` | internal | documents | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/api/src/documents/documents.service.ts:370` |
| `DOCUMENT_ASSET_METADATA_REQUIRED` | 422 | documents | ข้อมูลไม่ผ่านการตรวจสอบ กรุณาแก้ไขแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 422) |  | `apps/api/src/documents/documents.service.ts:239` |
| `DOCUMENT_ASSET_RECONCILIATION_REQUIRED` | 503 | documents | ระบบขัดข้องชั่วคราว กรุณาลองใหม่อีกครั้ง |  | `apps/api/src/documents/documents.service.ts:316` |
| `DOCUMENT_ASSET_RECORD_CREATE_FAILED` | internal | documents | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/api/src/documents/documents.service.ts:283` |
| `DOCUMENT_ASSET_RIGHTS_CONFIRMATION_REQUIRED` | 422 | documents | ข้อมูลไม่ผ่านการตรวจสอบ กรุณาแก้ไขแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 422) |  | `apps/api/src/documents/documents.service.ts:208` |
| `DOCUMENT_ASSET_ROLLBACK_REQUIRED` | 503 | documents | ระบบขัดข้องชั่วคราว กรุณาลองใหม่อีกครั้ง |  | `apps/api/src/documents/documents.service.ts:326` |
| `DOCUMENT_ASSET_SIZE_INVALID` | 422 | documents | ไฟล์ต้องมีขนาดไม่เกิน 8 MB | Files must be 8 MB or smaller. | `apps/api/src/documents/documents.service.ts:222` |
| `DOCUMENT_ASSET_STORAGE_UNAVAILABLE` | 503 | documents | พื้นที่จัดเก็บไฟล์ไม่พร้อมใช้งาน กรุณาลองใหม่อีกครั้ง | File storage is unavailable. Please try again. | `apps/api/src/documents/documents.service.ts:257`<br>`apps/api/src/documents/documents.service.ts:376` |
| `DOCUMENT_ASSET_TRANSACTION_EMPTY` | internal | documents | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/api/src/documents/documents.service.ts:308` |
| `DOCUMENT_BACKGROUND_ASSET_REQUIRED` | 422 | documents | ยังไม่ได้อัปโหลดภาพพื้นหลัง กรุณาอัปโหลดภาพหรือเลือกพื้นหลังแบบอื่น | No background image is uploaded. Upload one or choose another background. | `apps/api/src/documents/documents.service.ts:1928` |
| `DOCUMENT_BACKGROUND_RENDERER_UNSUPPORTED` | 422 | documents | ระบบยังไม่รองรับพื้นหลังแบบนี้ กรุณาเลือกพื้นหลังแบบอื่น | This background type is not supported yet. Please choose another background. | `apps/api/src/documents/documents.service.ts:1839` |
| `DOCUMENT_COMPLETED_PLACEMENT_REQUIRED` | 422 | documents | ข้อมูลไม่ผ่านการตรวจสอบ กรุณาแก้ไขแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 422) |  | `apps/api/src/documents/documents.service.ts:1514` |
| `DOCUMENT_EVALUATION_REQUIRED` | 422, internal | documents | ข้อมูลไม่ผ่านการตรวจสอบ กรุณาแก้ไขแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 422) |  | `apps/api/src/documents/documents.service.ts:1673`<br>`apps/worker/src/runtime/document.processor.ts:113` |
| `DOCUMENT_FONT_ASSET_NOT_REGISTERED` | 422 | documents | ยังไม่ได้เลือกฟอนต์เอกสารที่ลงทะเบียนแล้ว กรุณาเลือกฟอนต์ก่อนเผยแพร่ | No registered document font is selected. Choose a font before publishing. | `apps/api/src/documents/documents.service.ts:907` |
| `DOCUMENT_FONT_MAPPING_UNSUPPORTED` | 422, internal | documents | แม่แบบใช้ฟอนต์ได้เพียงแบบเดียว กรุณาเลือกฟอนต์เอกสารใหม่แล้วบันทึกอีกครั้ง | A template can use only one font. Choose the document font again and save. | `apps/api/src/documents/documents.service.ts:1758`<br>`apps/api/src/documents/documents.service.ts:1829` +3 |
| `DOCUMENT_IMAGE_ASSET_NOT_FOUND` | 422, internal | documents | ไม่พบไฟล์รูปในพื้นที่จัดเก็บ กรุณาอัปโหลดรูปใหม่ | The image file is missing from storage. Please upload it again. | `apps/api/src/documents/documents.service.ts:2004`<br>`apps/api/src/documents/documents.service.ts:2009` +5 |
| `DOCUMENT_IMAGE_ASSET_NOT_REGISTERED` | 422 | documents | รูปที่เลือกไม่อยู่ในคลังแล้ว กรุณาอัปโหลดรูปใหม่ | The selected image is no longer in the library. Please upload it again. | `apps/api/src/documents/documents.service.ts:1979` |
| `DOCUMENT_IMAGE_ASSET_REQUIRED` | 422 | documents | มีตราหรือลายเซ็นที่ยังไม่ได้เลือกรูป กรุณาเลือกรูปหรือลบองค์ประกอบนั้น | An emblem or signature has no image. Choose an image or remove the element. | `apps/api/src/documents/documents.service.ts:1937`<br>`apps/api/src/documents/documents.service.ts:1950` |
| `DOCUMENT_IMAGE_ASSET_TYPE_MISMATCH` | 422 | documents | รูปที่เลือกไม่ตรงประเภทการใช้งาน กรุณาเลือกรูปใหม่ | The selected image is the wrong type for this use. Please choose another image. | `apps/api/src/documents/documents.service.ts:1960`<br>`apps/api/src/documents/documents.service.ts:1992` |
| `DOCUMENT_NOT_READY` | 409 | documents | ข้อมูลขัดแย้งกับรายการที่มีอยู่แล้ว กรุณาตรวจสอบแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 409) |  | `apps/api/src/documents/documents.service.ts:1302` |
| `DOCUMENT_PLACEHOLDER_SOURCE_UNAVAILABLE` | 422, internal | documents | แม่แบบใช้ตัวแปรที่ระบบยังไม่มีข้อมูล เช่น จำนวนชั่วโมงรวม กรุณาลบตัวแปรนั้นก่อนเผยแพร่ | The template uses a variable the system has no data for, such as total hours. Remove it before publishing. | `apps/api/src/documents/documents.service.ts:1808`<br>`apps/worker/src/runtime/document-renderer.ts:163` +1 |
| `DOCUMENT_PLACEMENT_AMBIGUOUS` | 422 | documents | ข้อมูลไม่ผ่านการตรวจสอบ กรุณาแก้ไขแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 422) |  | `apps/api/src/documents/documents.service.ts:1496` |
| `DOCUMENT_PLACEMENT_REQUIRED` | 422, client | documents | ข้อมูลไม่ผ่านการตรวจสอบ กรุณาแก้ไขแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 422) |  | `apps/api/src/documents/documents.service.ts:1502`<br>`apps/web/app/pages/app/index.vue:385` |
| `DOCUMENT_PLACEMENT_SCOPE_MISMATCH` | 422 | documents | ข้อมูลไม่ผ่านการตรวจสอบ กรุณาแก้ไขแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 422) |  | `apps/api/src/documents/documents.service.ts:1522` |
| `DOCUMENT_SOURCE_DATA_INCOMPLETE` | 422 | documents | ข้อมูลไม่ผ่านการตรวจสอบ กรุณาแก้ไขแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 422) |  | `apps/api/src/documents/documents.service.ts:1556` |
| `DOCUMENT_TABLE_RENDERER_UNSUPPORTED` | 422 | documents | ข้อมูลไม่ผ่านการตรวจสอบ กรุณาแก้ไขแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 422) |  | `apps/api/src/documents/documents.service.ts:1819` |
| `DOCUMENT_TEMPLATE_INVALID` | 422, internal | documents | แม่แบบมีองค์ประกอบที่ระบบไม่รองรับ เช่น ตัวแปรที่ไม่รู้จักหรือองค์ประกอบหลุดขอบกระดาษ กรุณาตรวจแล้วบันทึกใหม่ | The template has unsupported elements, such as an unknown variable or an element outside the page. Please check and save again. | `apps/api/src/documents/documents.service.ts:1739`<br>`apps/api/src/documents/documents.service.ts:1776` +5 |
| `EVALUATION_SOURCE_INVALID` | 422 | documents | ข้อมูลไม่ผ่านการตรวจสอบ กรุณาแก้ไขแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 422) |  | `apps/api/src/documents/documents.service.ts:1684`<br>`apps/api/src/documents/documents.service.ts:1696` +1 |
| `FONT_ASSET_NOT_FOUND` | 422 | documents | ไม่พบไฟล์ฟอนต์ในพื้นที่จัดเก็บ กรุณาอัปโหลดฟอนต์ใหม่ | The font file is missing from storage. Please upload the font again. | `apps/api/src/documents/documents.service.ts:924` |
| `QUEUE_UNAVAILABLE` | 503 | documents | ระบบขัดข้องชั่วคราว กรุณาลองใหม่อีกครั้ง |  | `apps/api/src/documents/documents.service.ts:1047` |
| `TEMPLATE_DOCUMENT_TYPE_REQUIRED` | 422 | documents | ข้อมูลไม่ผ่านการตรวจสอบ กรุณาแก้ไขแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 422) |  | `apps/api/src/documents/documents.service.ts:566` |
| `ACTIVE_ACADEMIC_TERM_REQUIRED` | 422, 409 | evaluations | ข้อมูลไม่ผ่านการตรวจสอบ กรุณาแก้ไขแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 422) |  | `apps/api/src/evaluations/evaluations.service.ts:956`<br>`apps/api/src/evaluations/evaluations.service.ts:1056` +3 |
| `ACTIVE_CYCLE_REQUIRED` | 409 | evaluations | ข้อมูลขัดแย้งกับรายการที่มีอยู่แล้ว กรุณาตรวจสอบแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 409) |  | `apps/api/src/evaluations/evaluations.service.ts:1858` |
| `ACTIVE_ORGANIZATION_AND_EVALUATOR_REQUIRED` | 422 | evaluations | ข้อมูลไม่ผ่านการตรวจสอบ กรุณาแก้ไขแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 422) |  | `apps/api/src/evaluations/evaluations.service.ts:1961` |
| `AMBIGUOUS_STUDENT_REFERENCE` | 422 | evaluations | ข้อมูลไม่ผ่านการตรวจสอบ กรุณาแก้ไขแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 422) |  | `apps/api/src/evaluations/evaluations.service.ts:2612` |
| `ASSIGNMENT_ALREADY_EXISTS` | 409 | evaluations | ข้อมูลขัดแย้งกับรายการที่มีอยู่แล้ว กรุณาตรวจสอบแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 409) |  | `apps/api/src/evaluations/evaluations.service.ts:2000`<br>`apps/api/src/evaluations/evaluations.service.ts:2083` |
| `ASSIGNMENT_CYCLE_SCOPE_MISMATCH` | 422 | evaluations | ข้อมูลไม่ผ่านการตรวจสอบ กรุณาแก้ไขแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 422) |  | `apps/api/src/evaluations/evaluations.service.ts:1942` |
| `ASSIGNMENT_DEADLINE_INVALID` | 422 | evaluations | ข้อมูลไม่ผ่านการตรวจสอบ กรุณาแก้ไขแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 422) |  | `apps/api/src/evaluations/evaluations.service.ts:1947` |
| `ASSIGNMENT_EXPIRED` | 409 | evaluations | ข้อมูลขัดแย้งกับรายการที่มีอยู่แล้ว กรุณาตรวจสอบแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 409) |  | `apps/api/src/evaluations/evaluation.validation.ts:185` |
| `ASSIGNMENT_REFERENCE_INVALID` | 422 | evaluations | ข้อมูลไม่ผ่านการตรวจสอบ กรุณาแก้ไขแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 422) |  | `apps/api/src/evaluations/evaluations.service.ts:1825` |
| `ASSIGNMENT_SCOPE_MISMATCH` | 422 | evaluations | ข้อมูลไม่ผ่านการตรวจสอบ กรุณาแก้ไขแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 422) |  | `apps/api/src/evaluations/evaluations.service.ts:1914` |
| `ASSIGNMENT_STUDENT_MISMATCH` | 422 | evaluations | ข้อมูลไม่ผ่านการตรวจสอบ กรุณาแก้ไขแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 422) |  | `apps/api/src/evaluations/evaluations.service.ts:1895` |
| `ASSIGNMENT_TERM_MISMATCH` | 422 | evaluations | ข้อมูลไม่ผ่านการตรวจสอบ กรุณาแก้ไขแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 422) |  | `apps/api/src/evaluations/evaluations.service.ts:1922` |
| `COMPETENCY_CONTRACT_INCOMPLETE` | 422 | evaluations | ข้อมูลไม่ผ่านการตรวจสอบ กรุณาแก้ไขแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 422) |  | `apps/api/src/evaluations/evaluation.validation.ts:14`<br>`apps/api/src/evaluations/evaluation.validation.ts:27` +3 |
| `COMPETENCY_HARD_SKILL_NOT_APPLICABLE` | 422 | evaluations | แบบฟอร์มนี้ไม่มีข้อประเมิน Hard Skill สำหรับสำนักวิชาหรือหลักสูตรของนักศึกษา กรุณาเพิ่มหมวดเฉพาะสำนักวิชาในแบบฟอร์มก่อนส่ง | This form has no Hard Skill question for the student's school or program. Add a school-specific section before sending. | `apps/api/src/evaluations/evaluation.validation.ts:105` |
| `COMPETENCY_HARD_SKILL_REQUIRED` | 422 | evaluations | แบบฟอร์มต้องมีข้อประเมิน Hard Skill (หมวดเฉพาะสำนักวิชา) แบบให้คะแนนอย่างน้อย 1 ข้อ | The form needs at least one rated Hard Skill question (school-specific section). | `apps/api/src/evaluations/evaluation.validation.ts:86` |
| `COMPETENCY_QUESTION_NOT_REQUIRED` | 422 | evaluations | ทุกข้อในแบบฟอร์มต้องบังคับตอบ กรุณาบันทึกแบบฟอร์มใหม่อีกครั้ง | Every question must be required. Please save the form again. | `apps/api/src/evaluations/evaluation.validation.ts:79` |
| `COMPETENCY_SET_IN_USE` | 409 | evaluations | ข้อมูลขัดแย้งกับรายการที่มีอยู่แล้ว กรุณาตรวจสอบแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 409) |  | `apps/api/src/evaluations/evaluations.service.ts:503` |
| `COMPETENCY_SOFT_SKILL_REQUIRED` | 422 | evaluations | แบบฟอร์มต้องมีข้อประเมิน Soft Skill (หมวดทั่วไป) แบบให้คะแนนอย่างน้อย 1 ข้อ | The form needs at least one rated Soft Skill question (general section). | `apps/api/src/evaluations/evaluation.validation.ts:92` |
| `CYCLE_ACTIVATION_FAILED` | 409 | evaluations | ข้อมูลขัดแย้งกับรายการที่มีอยู่แล้ว กรุณาตรวจสอบแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 409) |  | `apps/api/src/evaluations/evaluations.service.ts:1394` |
| `CYCLE_ACTIVATION_INVALID` | 422 | evaluations | ข้อมูลไม่ผ่านการตรวจสอบ กรุณาแก้ไขแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 422) |  | `apps/api/src/evaluations/evaluations.service.ts:1325` |
| `CYCLE_ALREADY_EXISTS` | 409 | evaluations | ข้อมูลขัดแย้งกับรายการที่มีอยู่แล้ว กรุณาตรวจสอบแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 409) |  | `apps/api/src/evaluations/evaluations.service.ts:1010` |
| `CYCLE_CHANGED` | 409 | evaluations | ข้อมูลขัดแย้งกับรายการที่มีอยู่แล้ว กรุณาตรวจสอบแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 409) |  | `apps/api/src/evaluations/evaluations.service.ts:1439` |
| `CYCLE_CLOSE_FAILED` | 409 | evaluations | ข้อมูลขัดแย้งกับรายการที่มีอยู่แล้ว กรุณาตรวจสอบแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 409) |  | `apps/api/src/evaluations/evaluations.service.ts:1478` |
| `CYCLE_REFERENCE_INVALID` | 422 | evaluations | ข้อมูลไม่ผ่านการตรวจสอบ กรุณาแก้ไขแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 422) |  | `apps/api/src/evaluations/evaluations.service.ts:915` |
| `DRAFT_SAVE_FAILED` | 409 | evaluations | ข้อมูลขัดแย้งกับรายการที่มีอยู่แล้ว กรุณาตรวจสอบแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 409) |  | `apps/api/src/evaluations/evaluations.service.ts:2320` |
| `EVALUATION_ALREADY_SUBMITTED` | 409 | evaluations | ข้อมูลขัดแย้งกับรายการที่มีอยู่แล้ว กรุณาตรวจสอบแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 409) |  | `apps/api/src/evaluations/evaluations.service.ts:2529` |
| `EVALUATION_ANSWER_INVALID` | 422 | evaluations | ข้อมูลไม่ผ่านการตรวจสอบ กรุณาแก้ไขแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 422) |  | `apps/api/src/evaluations/evaluation.validation.ts:139`<br>`apps/api/src/evaluations/evaluation.validation.ts:176` +3 |
| `EVALUATION_ASSIGNMENT_INDEX_CONFIRMATION_REQUIRES_APPLY` | internal | evaluations | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/api/src/evaluations/assignment-index-migration.ts:136`<br>`apps/api/src/scripts/migrate-evaluation-assignment-index.ts:26` |
| `EVALUATION_ASSIGNMENT_INDEX_CONFLICT` | internal | evaluations | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/api/src/evaluations/assignment-index-migration.ts:325` |
| `EVALUATION_ASSIGNMENT_INDEX_DATABASE_UNAVAILABLE` | internal | evaluations | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/api/src/evaluations/assignment-index-migration.ts:128` |
| `EVALUATION_ASSIGNMENT_STUDENT_CYCLE_INDEX_CONFLICT` | internal | evaluations | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/api/src/evaluations/assignment-index-migration.ts:328` |
| `EVALUATION_INCOMPLETE` | 422 | evaluations | ข้อมูลไม่ผ่านการตรวจสอบ กรุณาแก้ไขแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 422) |  | `apps/api/src/evaluations/evaluation.validation.ts:154` |
| `EVALUATOR_ORGANIZATION_MISMATCH` | 422 | evaluations | ข้อมูลไม่ผ่านการตรวจสอบ กรุณาแก้ไขแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 422) |  | `apps/api/src/evaluations/evaluations.service.ts:1966` |
| `INVALID_CYCLE_WINDOW` | — | evaluations | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/api/src/evaluations/evaluations.service.ts:1058`<br>`apps/api/src/evaluations/evaluations.service.ts:1320` |
| `INVALID_STATE_TRANSITION` | 409 | evaluations | ข้อมูลขัดแย้งกับรายการที่มีอยู่แล้ว กรุณาตรวจสอบแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 409) |  | `apps/api/src/evaluations/evaluation.validation.ts:188`<br>`apps/api/src/evaluations/evaluations.service.ts:1293` +1 |
| `MIXED_RATING_SCALES` | 422 | evaluations | ข้อมูลไม่ผ่านการตรวจสอบ กรุณาแก้ไขแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 422) |  | `apps/api/src/evaluations/evaluation.validation.ts:65` |
| `REOPEN_POLICY_NOT_CONFIGURED` | 409 | evaluations | ข้อมูลขัดแย้งกับรายการที่มีอยู่แล้ว กรุณาตรวจสอบแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 409) |  | `apps/api/src/evaluations/evaluations.service.ts:2539` |
| `SCORING_WEIGHT_NOT_SUPPORTED` | 422 | evaluations | ข้อมูลไม่ผ่านการตรวจสอบ กรุณาแก้ไขแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 422) |  | `apps/api/src/evaluations/evaluation.validation.ts:49` |
| `STUDENT_PLACEMENT_PROFILE_INCOMPLETE` | 422 | evaluations | ข้อมูลไม่ผ่านการตรวจสอบ กรุณาแก้ไขแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 422) |  | `apps/api/src/evaluations/evaluations.service.ts:1904`<br>`apps/api/src/members/members.service.ts:3046` |
| `STUDENT_REFERENCE_INVALID` | 422 | evaluations | ข้อมูลไม่ผ่านการตรวจสอบ กรุณาแก้ไขแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 422) |  | `apps/api/src/evaluations/evaluations.service.ts:2422` |
| `SUBMIT_FAILED` | 409 | evaluations | ข้อมูลขัดแย้งกับรายการที่มีอยู่แล้ว กรุณาตรวจสอบแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 409) |  | `apps/api/src/evaluations/evaluations.service.ts:2401`<br>`apps/api/src/evaluations/evaluations.service.ts:2533` |
| `ACADEMIC_TERM_AMBIGUOUS` | 409 | members | ข้อมูลขัดแย้งกับรายการที่มีอยู่แล้ว กรุณาตรวจสอบแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 409) |  | `apps/api/src/members/members.service.ts:1733` |
| `ACADEMIC_TERM_NOT_FOUND` | 422 | members | ข้อมูลไม่ผ่านการตรวจสอบ กรุณาแก้ไขแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 422) |  | `apps/api/src/members/members.service.ts:1738` |
| `ACADEMIC_TERM_REFERENCE_MISMATCH` | 422 | members | ข้อมูลไม่ผ่านการตรวจสอบ กรุณาแก้ไขแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 422) |  | `apps/api/src/members/members.service.ts:1712` |
| `ACADEMIC_TERM_REFERENCE_NOT_FOUND` | 422 | members | ข้อมูลไม่ผ่านการตรวจสอบ กรุณาแก้ไขแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 422) |  | `apps/api/src/members/members.service.ts:330`<br>`apps/api/src/members/members.service.ts:1679` |
| `ACADEMIC_TERM_SEMESTER_AND_YEAR_REQUIRED` | 422 | members | ข้อมูลไม่ผ่านการตรวจสอบ กรุณาแก้ไขแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 422) |  | `apps/api/src/members/members.service.ts:1696` |
| `ACADEMIC_TERM_SEMESTER_INVALID` | 422 | members | ข้อมูลไม่ผ่านการตรวจสอบ กรุณาแก้ไขแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 422) |  | `apps/api/src/members/members.service.ts:1703` |
| `CONTACT_VALUE_TOO_LONG` | — | members | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/api/src/members/student-contacts.parser.ts:145` |
| `COURSE_PROGRAM_MISMATCH` | 422 | members | ข้อมูลไม่ผ่านการตรวจสอบ กรุณาแก้ไขแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 422) |  | `apps/api/src/members/members.service.ts:2062` |
| `COURSE_REFERENCE_INVALID` | 422 | members | ข้อมูลไม่ผ่านการตรวจสอบ กรุณาแก้ไขแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 422) |  | `apps/api/src/members/members.service.ts:2044` |
| `COURSE_REFERENCE_NOT_FOUND` | 422 | members | ข้อมูลไม่ผ่านการตรวจสอบ กรุณาแก้ไขแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 422) |  | `apps/api/src/members/members.service.ts:2056` |
| `DUPLICATE_SOURCE_EMAIL` | — | members | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/api/src/members/student-import.parser.ts:544` |
| `DUPLICATE_SOURCE_ID` | — | members | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/api/src/members/student-contacts.parser.ts:183`<br>`apps/api/src/members/student-import.parser.ts:537` |
| `EVALUATION_CYCLE_REFERENCE_INVALID` | 422 | members | ข้อมูลไม่ผ่านการตรวจสอบ กรุณาแก้ไขแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 422) |  | `apps/api/src/members/members.service.ts:224` |
| `EVALUATOR_ALREADY_EXISTS` | 409 | members | ข้อมูลขัดแย้งกับรายการที่มีอยู่แล้ว กรุณาตรวจสอบแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 409) |  | `apps/api/src/members/members.service.ts:2737` |
| `EVALUATOR_CREATE_FAILED` | 409 | members | ข้อมูลขัดแย้งกับรายการที่มีอยู่แล้ว กรุณาตรวจสอบแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 409) |  | `apps/api/src/members/members.service.ts:2702` |
| `IMPORT_COMMIT_RETRY` | 409 | members | ข้อมูลขัดแย้งกับรายการที่มีอยู่แล้ว กรุณาตรวจสอบแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 409) |  | `apps/api/src/members/student-import.service.ts:322`<br>`apps/api/src/members/student-import.service.ts:1116` |
| `IMPORT_DECISION_COUNT_INVALID` | 422 | members | ข้อมูลไม่ผ่านการตรวจสอบ กรุณาแก้ไขแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 422) |  | `apps/api/src/members/student-import.service.ts:271` |
| `IMPORT_EMAIL_ALREADY_USED` | 409 | members | ข้อมูลขัดแย้งกับรายการที่มีอยู่แล้ว กรุณาตรวจสอบแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 409) |  | `apps/api/src/members/student-import.service.ts:1011` |
| `IMPORT_REFERENCES_CHANGED` | 409 | members | ข้อมูลขัดแย้งกับรายการที่มีอยู่แล้ว กรุณาตรวจสอบแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 409) |  | `apps/api/src/members/student-import.service.ts:1136`<br>`apps/api/src/members/student-import.service.ts:1154` +2 |
| `IMPORT_ROW_ALREADY_COMMITTED` | 409 | members | ข้อมูลขัดแย้งกับรายการที่มีอยู่แล้ว กรุณาตรวจสอบแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 409) |  | `apps/api/src/members/student-import.service.ts:946` |
| `IMPORT_ROW_CHANGED` | 409 | members | ข้อมูลขัดแย้งกับรายการที่มีอยู่แล้ว กรุณาตรวจสอบแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 409) |  | `apps/api/src/members/student-import.service.ts:994`<br>`apps/api/src/members/student-import.service.ts:1031` +3 |
| `IMPORT_ROW_DUPLICATED` | 422 | members | ข้อมูลไม่ผ่านการตรวจสอบ กรุณาแก้ไขแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 422) |  | `apps/api/src/members/student-import.service.ts:280` |
| `IMPORT_ROW_NOT_COMMITTABLE` | 409 | members | ข้อมูลขัดแย้งกับรายการที่มีอยู่แล้ว กรุณาตรวจสอบแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 409) |  | `apps/api/src/members/student-import.service.ts:964` |
| `INVALID_ACADEMIC_YEAR` | — | members | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/api/src/members/student-import.parser.ts:471` |
| `INVALID_ADMISSION_YEAR` | — | members | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/api/src/members/student-import.parser.ts:481` |
| `INVALID_CONTACT_EMAIL` | — | members | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/api/src/members/student-contacts.parser.ts:137` |
| `INVALID_EMAIL` | — | members | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/api/src/members/student-import.parser.ts:443` |
| `INVALID_EVALUATOR_EMAIL` | — | members | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/api/src/members/student-import.parser.ts:420` |
| `INVALID_STUDENT_ID` | — | members | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/api/src/members/student-import.parser.ts:427` |
| `MONGODB_CONNECTION_NOT_READY` | internal | members | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/api/src/members/student-email-preflight.ts:46`<br>`apps/api/src/members/student-email-preflight.ts:118` |
| `NAME_REQUIRED` | — | members | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/api/src/members/student-import.parser.ts:436` |
| `ORGANIZATION_CREATE_FAILED` | 409 | members | ข้อมูลขัดแย้งกับรายการที่มีอยู่แล้ว กรุณาตรวจสอบแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 409) |  | `apps/api/src/members/members.service.ts:2581` |
| `ORGANIZATION_REFERENCE_INVALID` | 422 | members | ข้อมูลไม่ผ่านการตรวจสอบ กรุณาแก้ไขแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 422) |  | `apps/api/src/members/members.service.ts:2665`<br>`apps/api/src/members/members.service.ts:3020` |
| `ORGANIZATION_REFERENCE_NOT_FOUND` | 422 | members | ข้อมูลไม่ผ่านการตรวจสอบ กรุณาแก้ไขแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 422) |  | `apps/api/src/members/members.service.ts:2687`<br>`apps/api/src/members/members.service.ts:3056` |
| `PLACEMENT_ALREADY_EXISTS` | 409 | members | ข้อมูลขัดแย้งกับรายการที่มีอยู่แล้ว กรุณาตรวจสอบแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 409) |  | `apps/api/src/members/members.service.ts:3106`<br>`apps/api/src/members/members.service.ts:3161` |
| `PLACEMENT_CHANGED` | 409 | members | ข้อมูลขัดแย้งกับรายการที่มีอยู่แล้ว กรุณาตรวจสอบแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 409) |  | `apps/api/src/members/members.service.ts:2868`<br>`apps/api/src/members/members.service.ts:2963` |
| `PLACEMENT_COMPLETION_DATE_INVALID` | 422 | members | ข้อมูลไม่ผ่านการตรวจสอบ กรุณาแก้ไขแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 422) |  | `apps/api/src/members/members.service.ts:2877` |
| `PLACEMENT_COMPLETION_REQUIRED` | 422 | members | ข้อมูลไม่ผ่านการตรวจสอบ กรุณาแก้ไขแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 422) |  | `apps/api/src/members/members.service.ts:3004` |
| `PLACEMENT_CREATE_FAILED` | 409 | members | ข้อมูลขัดแย้งกับรายการที่มีอยู่แล้ว กรุณาตรวจสอบแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 409) |  | `apps/api/src/members/members.service.ts:3132` |
| `PLACEMENT_EVALUATIONS_INCOMPLETE` | 409 | members | ข้อมูลขัดแย้งกับรายการที่มีอยู่แล้ว กรุณาตรวจสอบแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 409) |  | `apps/api/src/members/members.service.ts:2889`<br>`apps/api/src/members/members.service.ts:2916` +2 |
| `PLACEMENT_STUDENT_SCOPE_MISMATCH` | 422 | members | ข้อมูลไม่ผ่านการตรวจสอบ กรุณาแก้ไขแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 422) |  | `apps/api/src/members/members.service.ts:3077` |
| `PLACEMENT_STUDENT_TERM_MISMATCH` | 422 | members | ข้อมูลไม่ผ่านการตรวจสอบ กรุณาแก้ไขแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 422) |  | `apps/api/src/members/members.service.ts:3068` |
| `PROGRAM_REQUIRED` | — | members | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/api/src/members/student-import.parser.ts:457` |
| `SCHOOL_REQUIRED` | — | members | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/api/src/members/student-import.parser.ts:450` |
| `STUDENT_CHANGED` | 409 | members | ข้อมูลขัดแย้งกับรายการที่มีอยู่แล้ว กรุณาตรวจสอบแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 409) |  | `apps/api/src/members/members.service.ts:2372` |
| `STUDENT_CREATE_FAILED` | 409 | members | ข้อมูลขัดแย้งกับรายการที่มีอยู่แล้ว กรุณาตรวจสอบแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 409) |  | `apps/api/src/members/members.service.ts:2114` |
| `STUDENT_EMAIL_ALREADY_USED` | 409 | members | ข้อมูลขัดแย้งกับรายการที่มีอยู่แล้ว กรุณาตรวจสอบแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 409) |  | `apps/api/src/members/members.service.ts:1981` |
| `STUDENT_EMAIL_DATA_REQUIRES_RECONCILIATION` | internal | members | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/api/src/members/student-email-preflight.ts:130` |
| `STUDENT_EMAIL_MIGRATION_DATABASE_CONFIRMATION_MISMATCH` | internal | members | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/api/src/members/student-email-preflight.ts:120` |
| `STUDENT_EMAIL_MIGRATION_REQUIRES_WRITE_PAUSE` | internal | members | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/api/src/members/student-email-preflight.ts:123` |
| `STUDENT_HAS_OPEN_PLACEMENT` | 409 | members | ข้อมูลขัดแย้งกับรายการที่มีอยู่แล้ว กรุณาตรวจสอบแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 409) |  | `apps/api/src/members/members.service.ts:2162`<br>`apps/api/src/members/members.service.ts:2457` +1 |
| `STUDENT_SCOPE_TRANSFER_REQUIRES_CLOSED_PLACEMENT` | 409 | members | ข้อมูลขัดแย้งกับรายการที่มีอยู่แล้ว กรุณาตรวจสอบแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 409) |  | `apps/api/src/members/members.service.ts:2190` |
| `STUDENT_STATUS_CHANGED` | 409 | members | ข้อมูลขัดแย้งกับรายการที่มีอยู่แล้ว กรุณาตรวจสอบแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 409) |  | `apps/api/src/members/members.service.ts:2247`<br>`apps/api/src/members/members.service.ts:2295` +1 |
| `WORKBOOK_COLUMN_LIMIT_EXCEEDED` | internal | members | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/api/src/members/student-contacts.parser.ts:31`<br>`apps/api/src/members/student-import.parser.ts:221` |
| `WORKBOOK_EMPTY` | 422 | members | ข้อมูลไม่ผ่านการตรวจสอบ กรุณาแก้ไขแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 422) |  | `apps/api/src/members/student-import.service.ts:93` |
| `WORKBOOK_INVALID` | internal | members | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/api/src/members/student-import.parser.ts:206` |
| `WORKBOOK_NO_STUDENT_ROWS` | internal | members | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/api/src/members/student-contacts.parser.ts:169`<br>`apps/api/src/members/student-import.parser.ts:522` |
| `WORKBOOK_ROW_LIMIT_EXCEEDED` | internal | members | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/api/src/members/student-contacts.parser.ts:117`<br>`apps/api/src/members/student-import.parser.ts:487` |
| `WORKBOOK_SHEET_LIMIT_EXCEEDED` | internal | members | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/api/src/members/student-contacts.parser.ts:25`<br>`apps/api/src/members/student-import.parser.ts:209` |
| `WORKBOOK_TOO_LARGE` | 413 | members | ข้อมูลที่ส่งมีขนาดใหญ่เกินไป กรุณาลดขนาดไฟล์หรือเนื้อหาแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 413) |  | `apps/api/src/members/student-import.service.ts:96` |
| `WORKBOOK_TYPE_INVALID` | 422 | members | ข้อมูลไม่ผ่านการตรวจสอบ กรุณาแก้ไขแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 422) |  | `apps/api/src/members/student-import.service.ts:1297` |
| `EXPORT_ROW_LIMIT_EXCEEDED` | 422 | reports | ข้อมูลไม่ผ่านการตรวจสอบ กรุณาแก้ไขแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 422) |  | `apps/api/src/reports/report-export.service.ts:292`<br>`apps/api/src/reports/report-export.service.ts:915` |
| `EXPORT_SCOPE_REFERENCE_MISSING` | 422 | reports | ข้อมูลไม่ผ่านการตรวจสอบ กรุณาแก้ไขแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 422) |  | `apps/api/src/reports/report-export.service.ts:996` |
| `EXPORT_STUDENT_REFERENCE_UNRESOLVED` | 422 | reports | ข้อมูลไม่ผ่านการตรวจสอบ กรุณาแก้ไขแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 422) |  | `apps/api/src/reports/report-export.service.ts:842` |
| `INVALID_ASSIGNMENT_EXPORT_FORMAT` | 422 | reports | ข้อมูลไม่ผ่านการตรวจสอบ กรุณาแก้ไขแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 422) |  | `apps/api/src/reports/report-export.service.ts:197` |
| `INVALID_EXPORT_FIELDS` | 422 | reports | ข้อมูลไม่ผ่านการตรวจสอบ กรุณาแก้ไขแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 422) |  | `apps/api/src/reports/report-export.service.ts:204` |
| `INVALID_STUDENT_DIRECTORY_EXPORT_FORMAT` | 422, internal | reports | ข้อมูลไม่ผ่านการตรวจสอบ กรุณาแก้ไขแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 422) |  | `apps/api/src/reports/report-export.service.ts:192`<br>`apps/worker/src/runtime/report-export.processor.ts:97` |
| `REPORT_EXPORT_EXPIRED` | 409 | reports | ข้อมูลขัดแย้งกับรายการที่มีอยู่แล้ว กรุณาตรวจสอบแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 409) |  | `apps/api/src/reports/report-export.service.ts:603` |
| `REPORT_EXPORT_NOT_READY` | 409 | reports | ข้อมูลขัดแย้งกับรายการที่มีอยู่แล้ว กรุณาตรวจสอบแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 409) |  | `apps/api/src/reports/report-export.service.ts:552`<br>`apps/api/src/reports/report-export.service.ts:614` +1 |
| `REPORT_EXPORT_STORAGE_UNAVAILABLE` | internal | reports | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/api/src/reports/report-export.service.ts:723` |
| `SENSITIVE_EXPORT_PERMISSION_REQUIRED` | 403 | reports | คุณไม่มีสิทธิ์ดำเนินการนี้ (ข้อความทั่วไปตาม HTTP 403) |  | `apps/api/src/reports/report-export.service.ts:211`<br>`apps/api/src/reports/report-export.service.ts:219` |
| `STUDENT_DIRECTORY_EXPORT_SNAPSHOT_INCOMPLETE` | 422 | reports | ข้อมูลไม่ผ่านการตรวจสอบ กรุณาแก้ไขแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 422) |  | `apps/api/src/reports/report-export.service.ts:909`<br>`apps/api/src/reports/report-export.service.ts:921` |
| `STUDENT_DIRECTORY_EXPORT_UNAVAILABLE` | 422 | reports | ข้อมูลไม่ผ่านการตรวจสอบ กรุณาแก้ไขแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 422) |  | `apps/api/src/reports/report-export.service.ts:885` |
| `AUDIT_SCOPE_INDEX_MIGRATION_ARGUMENT_INVALID` | internal | scripts | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/api/src/scripts/migrate-audit-scope-indexes.ts:18` |
| `CONFIRMED_DATABASE_MISMATCH` | internal | scripts | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/api/src/scripts/migrate-report-export-indexes.ts:25` |
| `EMAIL_TEMPLATE_INDEX_MIGRATION_ARGUMENT_INVALID` | internal | scripts | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/api/src/scripts/migrate-email-template-indexes.ts:16` |
| `EVALUATION_ASSIGNMENT_INDEX_DATABASE_CONFIRMATION_REQUIRED` | internal | scripts | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/api/src/scripts/migrate-evaluation-assignment-index.ts:29` |
| `EVALUATION_ASSIGNMENT_INDEX_MIGRATION_ARGUMENT_INVALID` | internal | scripts | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/api/src/scripts/migrate-evaluation-assignment-index.ts:18` |
| `OIDC_IDENTITY_INDEX_MIGRATION_ARGUMENT_INVALID` | internal | scripts | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/api/src/scripts/migrate-oidc-identity-index.ts:22` |
| `STUDENT_EMAIL_MIGRATION_ARGUMENT_INVALID` | internal | scripts | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/api/src/scripts/profile-student-email-uniqueness.ts:19` |
| `STUDENT_EMAIL_MIGRATION_FLAGS_REQUIRE_APPLY` | internal | scripts | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/api/src/scripts/profile-student-email-uniqueness.ts:28` |
| `DEVELOPMENT_SMTP_MUST_BE_LOCAL` | 422 | system-settings | ข้อมูลไม่ผ่านการตรวจสอบ กรุณาแก้ไขแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 422) |  | `apps/api/src/system-settings/smtp-settings.service.ts:293` |
| `SMTP_PASSWORD_REQUIRED` | 422, internal | system-settings | ข้อมูลไม่ผ่านการตรวจสอบ กรุณาแก้ไขแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 422) |  | `apps/api/src/system-settings/smtp-settings.service.ts:81`<br>`apps/api/src/system-settings/smtp-settings.service.ts:153` +1 |
| `SMTP_SETTINGS_VERSION_CONFLICT` | 409 | system-settings | ข้อมูลขัดแย้งกับรายการที่มีอยู่แล้ว กรุณาตรวจสอบแล้วลองใหม่ (ข้อความทั่วไปตาม HTTP 409) |  | `apps/api/src/system-settings/smtp-settings.service.ts:65`<br>`apps/api/src/system-settings/smtp-settings.service.ts:135` |
| `SMTP_TEST_QUEUE_UNAVAILABLE` | 503 | system-settings | ระบบขัดข้องชั่วคราว กรุณาลองใหม่อีกครั้ง |  | `apps/api/src/system-settings/smtp-settings.service.ts:190` |

## Worker (25)

| รหัส (Code) | HTTP | โมดูล | ข้อความที่ผู้ใช้เห็น | English | ตำแหน่งในโค้ด |
| --- | --- | --- | --- | --- | --- |
| `DELIVERY_LEASE_LOST` | internal | runtime | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/worker/src/runtime/email.processor.ts:465` |
| `DELIVERY_SOURCE_INVALID` | internal | runtime | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/worker/src/runtime/email.processor.ts:320` |
| `DOCUMENT_COLOR_INVALID` | internal | runtime | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/worker/src/runtime/document-renderer.ts:1054` |
| `DOCUMENT_DATE_INVALID` | internal | runtime | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/worker/src/runtime/document-renderer.ts:1045` |
| `DOCUMENT_IMAGE_ASSET_CHECKSUM_MISMATCH` | internal | runtime | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/worker/src/runtime/document.processor.ts:204` |
| `DOCUMENT_IMAGE_ASSET_SOURCE_INVALID` | internal | runtime | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/worker/src/runtime/document.processor.ts:182`<br>`apps/worker/src/runtime/document.processor.ts:186` +2 |
| `DOCUMENT_IMAGE_INVALID` | internal | runtime | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/worker/src/runtime/document-renderer.ts:618` |
| `DOCUMENT_SOURCE_INVALID` | internal | runtime | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/worker/src/runtime/document.processor.ts:110` |
| `DOCUMENT_SOURCE_SNAPSHOT_REQUIRED` | internal | runtime | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/worker/src/runtime/document.processor.ts:451` |
| `DOCUMENT_STATUS_CHANGED` | internal | runtime | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/worker/src/runtime/document-issue.ts:81` |
| `DOCUMENT_TABLE_DATA_REQUIRED` | internal | runtime | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/worker/src/runtime/document-renderer.ts:280` |
| `DOCUMENT_TABLE_LAYOUT_INVALID` | internal | runtime | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/worker/src/runtime/document-renderer.ts:455`<br>`apps/worker/src/runtime/document-renderer.ts:460` +1 |
| `DOCUMENT_TEXT_OVERFLOW` | internal | runtime | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/worker/src/runtime/document-renderer.ts:358` |
| `EXPORT_SNAPSHOT_INCOMPLETE` | internal | runtime | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/worker/src/runtime/report-export.processor.ts:89` |
| `FONT_ASSET_CHECKSUM_MISMATCH` | internal | runtime | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/worker/src/runtime/document.processor.ts:146` |
| `FONT_ASSET_REQUIRED` | internal | runtime | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/worker/src/runtime/document.processor.ts:127` |
| `FONT_NOT_IN_S3` | internal | runtime | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/worker/src/runtime/document.processor.ts:163` |
| `INTERRUPTED_BEFORE_SEND` | — | runtime | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/worker/src/runtime/email.processor.ts:124` |
| `INVITATION_REVOKED` | internal | runtime | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/worker/src/runtime/email.processor.ts:382` |
| `INVITATION_VERSION_STALE` | internal | runtime | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/worker/src/runtime/email.processor.ts:340` |
| `QUEUE_RETRYABLE_FAILURE` | — | runtime | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/worker/src/runtime/document.processor.ts:369` |
| `RECIPIENT_DOMAIN_NOT_FOUND` | internal | runtime | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/worker/src/runtime/email.processor.ts:333` |
| `SMTP_CONFIGURATION_CHANGED` | internal | runtime | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/worker/src/runtime/email.processor.ts:626` |
| `UNKNOWN_DOCUMENT_PLACEHOLDER` | internal | runtime | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/worker/src/runtime/document-renderer.ts:166` |
| `UNSUPPORTED_EXPORT_FORMAT` | internal | runtime | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/worker/src/runtime/report-export.processor.ts:110` |

## Web (14)

| รหัส (Code) | HTTP | โมดูล | ข้อความที่ผู้ใช้เห็น | English | ตำแหน่งในโค้ด |
| --- | --- | --- | --- | --- | --- |
| `CLIENT_COMPONENT_ERROR` | client | global | หน้าเว็บส่วนหนึ่งทำงานผิดพลาด (บั๊กในหน้าเว็บ) |  | `apps/web/app/plugins/error-reporter.client.ts` |
| `CLIENT_SCRIPT_ERROR` | client | global | สคริปต์ในหน้าเว็บเกิดข้อผิดพลาด |  | `apps/web/app/plugins/error-reporter.client.ts` |
| `CLIENT_UNHANDLED_REJECTION` | client | global | งานเบื้องหลังในหน้าเว็บล้มเหลวโดยไม่มีการจัดการ |  | `apps/web/app/plugins/error-reporter.client.ts` |
| `DOCUMENT_DOWNLOAD_URL_INVALID` | client | pages | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/web/app/pages/app/index.vue:1296` |
| `DOCUMENT_EVALUATION_SOURCE_INCOMPLETE` | client | pages | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/web/app/pages/app/index.vue:410` |
| `STUDENT_SCOPE_REQUIRED` | client | pages | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/web/app/pages/app/index.vue:271` |
| `UPLOAD_FILE_TOO_LARGE` | client | pages | ไฟล์ต้นฉบับใหญ่เกิน 20 MB กรุณาลดขนาดรูปก่อนอัปโหลด |  | `apps/web/app/pages/app/documents.vue:3284` |
| `UPLOAD_NOT_AN_IMAGE` | client | pages | ไฟล์ที่เลือกไม่ใช่รูปภาพ (รองรับ PNG, JPG, WEBP, GIF, BMP, SVG) |  | `apps/web/app/pages/app/documents.vue:3271` |
| `DOCUMENT_IDEMPOTENCY_INPUT_INVALID` | client | utils | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/web/app/utils/student-documents.ts:87` |
| `PAGINATED_LIST_CHANGED_DURING_READ` | client | utils | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/web/app/utils/load-all-pages.ts:29` |
| `PAGINATED_LIST_ID_INVALID` | client | utils | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/web/app/utils/load-all-pages.ts:57`<br>`apps/web/app/utils/load-all-pages.ts:67` |
| `PAGINATED_LIST_INCOMPLETE` | client | utils | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/web/app/utils/load-all-pages.ts:75` |
| `PAGINATION_METADATA_INVALID` | client | utils | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/web/app/utils/load-all-pages.ts:49` |
| `PAGINATION_PAGE_SIZE_INVALID` | client | utils | ใช้ภายในระบบ (บันทึกใน log / สถานะงาน ไม่แสดงตรงต่อผู้ใช้) |  | `apps/web/app/utils/load-all-pages.ts:38` |

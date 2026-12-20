SET LOCAL app.attendance_actor_id='m1';
SET LOCAL app.attendance_actor_role='ADMIN';
SET LOCAL app.attendance_reason='Synthetic historical import';
INSERT INTO "AttendancePolicy"(id,name,"timeZone") VALUES ('flex','Flexible','Asia/Manila');
INSERT INTO "AttendancePolicyDay"("policyId",weekday,"isWorkingDay","requiredMinutes") SELECT 'flex',n,n BETWEEN 1 AND 5,CASE WHEN n BETWEEN 1 AND 5 THEN 480 ELSE 0 END FROM generate_series(0,6)n;
INSERT INTO "AttendancePolicyAssignment"(id,"employeeId","policyId","effectiveFrom") SELECT 'a'||id,id,'flex','2026-01-01' FROM "Employee";
INSERT INTO "AttendanceWorkSession"(id,"employeeId","startedAt","endedAt")
SELECT e.id||'-'||n,e.id,'2026-11-02 09:00+08'::timestamptz+n*interval '1 day','2026-11-02 17:00+08'::timestamptz+n*interval '1 day'+CASE WHEN n=21 AND e.id='es1' THEN interval '9 hours' WHEN n=22 AND e.id='es2' THEN interval '1 hour' ELSE interval '0' END
FROM "Employee" e CROSS JOIN generate_series(0,39)n WHERE n%7<5 AND NOT(n=22 AND e.id='es1');
INSERT INTO "AttendanceAdjustment"(id,"requestKey","employeeId","requestedById","sessionId",type,"overtimeMinutes","proposedStartedAt","proposedEndedAt",reason,status,"verifiedById","verifiedAt","verificationNote")
VALUES ('legacy','historical','es1','s1','es1-21','OVERTIME',120,'2026-11-24 00:00+08','2026-11-24 02:00+08','Overnight work before leave','VERIFIED','h1','2026-11-24 03:00+08','Department verified');
INSERT INTO "LeaveRequest"(id,"requestKey","employeeId","requestedById","routeDepartmentId","verifiedById","verifiedAt",type,reason,"startDate","endDate",status,version,"updatedAt") VALUES ('leave',gen_random_uuid(),'es1','s1','d1','h1','2026-11-20','ANNUAL','Approved overnight boundary','2026-11-24','2026-11-24','APPROVED',3,now());
INSERT INTO "LeaveRequestDay"(id,"requestId","employeeId","assignmentId","workDate","timeZone","policyName","baseRequiredMinutes","leaveMinutes") VALUES ('ld','leave','es1','aes1','2026-11-24','Asia/Manila','Flexible',480,480);
INSERT INTO "LeaveDecision"(id,"requestId","actorId","actionId",action,"fromStatus","toStatus",note,version)
VALUES ('l1','leave','s1',gen_random_uuid(),'SUBMITTED',NULL,'SUBMITTED','Planned leave',1),('l2','leave','h1',gen_random_uuid(),'VERIFIED','SUBMITTED','VERIFIED','Verified leave',2),('l3','leave','m1',gen_random_uuid(),'APPROVED','VERIFIED','APPROVED','Approved leave',3);
INSERT INTO "PayrollConfiguration"(id,frequency,"effectiveFrom","createdById","changeReason","updatedAt") VALUES ('month','MONTHLY','2026-01-01','m2','Synthetic monthly payroll',now());
INSERT INTO "PayrollPeriod"(id,"configurationId","startDate","endDate","cutoffLabel","createdById") SELECT 'p'||n,'month',make_date(2026,n,1),make_date(2026,n,1)+interval '1 month -1 day','Month '||n,'m2' FROM generate_series(1,11)n;
INSERT INTO "PayrollRun"(id,"periodId",status,"calculationCount","createdById","updatedAt") SELECT 'run'||id,id,'CALCULATED',1,'m2',now() FROM "PayrollPeriod";
INSERT INTO "PayrollRunCalculation"(id,"runId",revision,status,"createdById","grossTotal","deductionsTotal","netTotal","calculatedItemCount","inputSnapshot") SELECT 'calc'||id,id,1,'COMPLETE','m2',80000,4000,76000,4,'{"synthetic":true}' FROM "PayrollRun";
INSERT INTO "PayrollRunItem"(id,"calculationId","employeeId","employeeNumberSnapshot","employeeNameSnapshot","employmentTypeSnapshot",status,"grossAmount","deductionsAmount","netAmount","compensationSnapshot","attendanceSnapshot",warnings,blocks)
SELECT c.id||e.id,c.id,e.id,e."employeeId",e."fullName",'FULL_TIME','CALCULATED',20000,1000,19000,'{"gross":20000}','{"synthetic":true}','[]','[]' FROM "PayrollRunCalculation" c CROSS JOIN "Employee" e;
INSERT INTO "Invoice"(id,"invoiceNumber","clientId","requestId",description,total,"issueDate","dueDate","createdById","updatedAt")
SELECT 'inv-'||id,'QA-'||id,"clientId",id,'Synthetic draft',1250,'2026-12-01','2026-12-31','m2',now() FROM "ServiceRequest" WHERE id LIKE 'series-%' AND split_part(id,'-',2)::int<=24;

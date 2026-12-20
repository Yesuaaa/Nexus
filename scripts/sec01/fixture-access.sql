-- Dedicated disposable role only. Restrict reads to the fixture and notifications to fixture users.
CREATE POLICY qa_period_read ON "PayrollPeriod" FOR SELECT TO qa_app USING ("configurationId"='month');
CREATE POLICY qa_configuration_read ON "PayrollConfiguration" FOR SELECT TO qa_app USING (id='month');
CREATE POLICY qa_run_read ON "PayrollRun" FOR SELECT TO qa_app USING (id LIKE 'runp%');
CREATE POLICY qa_calculation_read ON "PayrollRunCalculation" FOR SELECT TO qa_app USING (id LIKE 'calcrunp%');
CREATE POLICY qa_item_read ON "PayrollRunItem" FOR SELECT TO qa_app USING ("calculationId" LIKE 'calcrunp%');
CREATE POLICY qa_invoice_read ON "Invoice" FOR SELECT TO qa_app USING (id LIKE 'inv-series-%');
CREATE POLICY qa_notice_read ON "WorkflowNotification" FOR SELECT TO qa_app USING ("userId" IN ('s1','s2','h1','h2','m1','m2','r1'));
CREATE POLICY qa_notice_write ON "WorkflowNotification" FOR INSERT TO qa_app WITH CHECK ("userId" IN ('s1','s2','h1','h2','m1','m2','r1'));

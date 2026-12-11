# Admin page access

Superadmins open **Administration → Account Management** in the sidebar. It contains **Client Management** and **Employee Management**. In **Create Employee**, Superadmins choose **Staff** or **Admin** under **Login account**. Admins with employee creation access can create Staff. New Admins start with employee self-service.

Open an Admin's row actions and choose **Access Control**. The editor groups delegable pages by module. The module switches apply an action to the child pages that support it. Use **Read**, **Create**, **Edit**, and **Delete** on individual pages to change the selection. Create, Edit, and Delete require Read for that page.

The HR, Workforce, Client & Services, and Payroll presets are starting selections. Applying a preset fills the editor without saving. Superadmins can change individual switches before applying the final selection. Vendor Bills isn't part of any preset and stays off until a Superadmin turns it on for the account. The migration preserves existing assignments until a Superadmin saves page permissions. After saving, the account's page permissions take effect on its next API request.

The fixed system roles are `SUPERADMIN`, `ADMIN`, `STAFF`, and `USER`. The editor grants access to supported pages and actions within those role boundaries. Superadmins manage Admin access and reset passwords. Existing workflow states, ownership, and account lifecycle checks apply to delegated operations. The API records page permission changes in Administration Logs and requires the editor to reload if the account's permissions changed concurrently.

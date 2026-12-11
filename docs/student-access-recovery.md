# Student access recovery

New students create a username and password. After signup, the student returns to Log In and uses a class code to join their teacher’s class. Accounts that log in with email still use the email reset form.

Students without a guardian email choose one question and enter a private answer. The server stores a salted hash and permits five attempts per username in a 15-minute window. Guardian email requires confirmation before the server issues a reset link. Confirmation and reset links expire after 30 minutes. Older username accounts created without question or guardian recovery can still redeem their legacy backup key or previously issued teacher code at the original recovery URLs.

The secured local emulator supports username signup and question recovery. Render sends guardian confirmation and password reset links through the same Mailjet API settings as teacher approval emails. Add `STUDENT_GUARDIAN_MAIL_ENABLED=true` on Render only when deploying a build with guardian delivery support. The service advertises guardian recovery only when the switch and all three Mailjet settings are present. Check confirmation, reset, and sign-in with a test account on the live site. The backend removes the queued message after each delivery attempt, and the verification and reset links expire independently.

The protected-page guard now offers student accounts a retry dialog when their profile read fails. The existing session stays signed in, and protected content stays hidden until the profile is successfully checked. The dialog remains visible while the rest of the page is hidden and offers Try Again or Return to Sign In.

Missing profiles and inactive accounts still sign out. Accounts with another role redirect to their corresponding dashboard. Session changes invalidate pending profile responses before they can reveal protected content. Firestore permissions remain responsible for data access.

`node tests/student-auth-guard-browser.cjs` verifies the actual guard and shared student styles in Chrome with mocked Firebase. It covers connection failure/retry, dialog visibility, hidden content, sign-out during a delayed read, wrong roles and missing/inactive profiles. All existing 46 unit tests pass. No database or rule changes were required.

Live UI acceptance and physical phone testing remain pending.

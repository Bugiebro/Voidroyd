# User Logins Folder

This dedicated folder stores registered Voidroyd player accounts and login activity:

- `accounts.json`: Summary index of all registered usernames, creation timestamps, last login timestamps, and login counts.
- `<username>.json`: Per-account login record created on registration and updated on each sign-in (with salted scrypt password hashes; plaintext passwords are never stored).

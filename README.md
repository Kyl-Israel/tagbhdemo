# TAGBH — Boarding House Finder (Tagbilaran City)

## Pages

```
index.html            Map (ratings + See all reviews in the details panel)
landlord.html         Landlord dashboard: add/edit boarding houses, rooms, views, reviews and replies
admin.html            Edit everything, link houses to landlords, approve new listings
verify.html           Verifiers check landlords' proof: verify, put on hold, or reject
login.html, signup.html   Log in / sign up for students and landlords (email or Google)
browse.html, universities.html, contact.html, about.html   Blank for now
```

Each page has its own `css/<page>.css` and `js/<page>.js`. Shared files:

```
css/base.css          Colors, buttons, side menu, stars
css/forms.css         Shared form styles (admin + landlord)
js/common.js          Icons, side menu, map tiles
js/config.js          Your settings (Firebase, optional CARTO key)
js/firebase.js        Firebase connection
js/house-form.js      Shared boarding house form (admin + landlord)
js/session.js         Who's logged in (menu, map)
js/auth-page.js       Shared log in / sign up logic
js/roles.js           Works out if an account is a student, landlord, verifier or admin
js/data.js            Starting data (197 boarding houses)
js/index-data.js      Loads Firebase data for the map, falls back to data.js
firestore.rules       Who can edit the database
```

## Test on your computer

Use a local server. Double-clicking `index.html` won't work for the Firebase parts.

- **VS Code:** install the "Live Server" extension, open the folder, then click **Go Live**.
- **Python:** in this folder, run `python -m http.server 8000`, then open http://localhost:8000.

## Set up Firebase (one time)

1. In the [Firebase console](https://console.firebase.google.com), open your project and add a **Web app**. Copy its config into `js/config.js`.
2. Go to **Build → Firestore Database** and create the database.
3. Go to **Build → Authentication**. Turn on **Email/Password**, then add your account under **Users**.
4. Open **Firestore → Rules** and paste in `firestore.rules`. Put your admin email in `isAdmin()`, then click **Publish**.
5. Open `admin.html`, sign in, and click **Import boarding houses**.
6. For **Continue with Google** on the Log in / Sign up pages:
   - **Authentication → Sign-in method → Add new provider → Google**, turn it on, pick a support email, **Save**.
   - **Authentication → Settings → Authorized domains → Add domain**: add your Netlify address (like `tagbh.netlify.app`) and `127.0.0.1` for Live Server.

After that, every save on the admin page goes straight to Firebase, and the map shows it the next time it's loaded.

## Landlords

- Landlords sign up on Sign up (choose Landlord) and must confirm their email before they can do anything.
- Before their boarding houses show on the map, they verify their account once: on their dashboard they send photos or PDFs of a business or Mayor's permit, a DTI/SEC registration, or a utility bill (plus their DTI/SEC number if they have one).
- After a verifier verifies them, their waiting boarding houses go on the map, and new ones go live right away.
- To give a landlord an existing boarding house, type their email in **Landlord email** on that house in `admin.html`.
- Landlord emails are kept private in `owners/{houseId}`, not on the public boarding house. (Older listings are moved there automatically the first time the admin opens `admin.html`.)
- Views count once per visitor per boarding house per day. The map signs each browser in anonymously, in the background, just to tell visitors apart; this needs **Anonymous** turned on in Authentication → Sign-in method.

## Verifiers

- `verify.html` is for verifiers and the admin. It lists landlords as Pending, On hold, Verified and Rejected. Verified and Rejected show the newest 20 first, with **Show more** for the rest.
- Open one to see their documents, contact number, business registration (with a link to search it on DTI) and boarding houses. Then **Verify**, **Put on hold** (with a note saying what's missing) or **Reject** (with a reason). The landlord sees the note on their dashboard and can send proof again.
- Documents are deleted when a landlord is verified or rejected. They're only kept while On hold.
- When a verifier opens a request, it's hidden from the other verifiers until they decide or close it. If they leave it open for 15 minutes without activity, it shows again for everyone.
- Rejected requests are removed automatically 30 days after the rejection. A verifier can also remove one earlier with **Remove**.
- **Adding verifiers:** as the admin, open `verify.html` → **Verifiers** → type their email → **Add**. They log in on the normal Log in page (or sign up with that email first) and go straight to the Verify page.
- Documents are saved in Firestore (each shrunk to under 1 MB), because file storage isn't available on the free Spark plan.

## App Check (optional, blocks scripts and bots)

**A. Create the key (Google Cloud console)**
1. Open console.cloud.google.com and pick the project **tagbh-a03ea** at the top.
2. Search for **reCAPTCHA** (the page may be called **Fraud Defense**). If asked, click **Enable** for the reCAPTCHA Enterprise API.
3. Click **Create key**. Name: `TAGBH website`. Platform: **Web**.
4. Under domains, add your Netlify address without `https://`, like `tagbh.netlify.app` (and your own domain if you have one). Don't add `localhost` or `127.0.0.1`.
5. Leave **Use checkbox challenge** unticked. Click **Create key**, then copy the key ID.

**B. Register it (Firebase console)**
1. Firebase console → **Security → App Check** → **Apps** tab.
2. Click your web app → **reCAPTCHA Enterprise** → paste the key ID → leave the TTL (1 hour) and threshold (0.5) as they are → **Save**.

**C. Turn it on in the website**
1. In `js/config.js`, add this line above `firebase: {`:
   `appCheckKey: 'PASTE-THE-KEY-ID-HERE',`
2. Push to GitHub so Netlify deploys it.

**D. Let Live Server keep working**
1. Open the map with Live Server, press **F12 → Console**, and copy the code after `AppCheck debug token:`.
2. Firebase → **App Check → Apps** → the **⋮** menu on your web app → **Manage debug tokens** → **Add debug token** → paste → **Save**. (If the console shows two tokens, add both.)
3. Keep these tokens private. Delete them there if they ever leak.

**E. Enforce (after a day or two)**
1. Firebase → **App Check → APIs** tab → **Cloud Firestore**. Wait until almost all requests show as **Verified**.
2. Click **Enforce** → **Confirm**. Do the same for **Authentication** if it's listed.
3. Test log in, Google sign-in, reviews and the map on your Netlify site. If something breaks, click **Unenforce** and tell me what happened.

## Accounts: students and landlords

- **Sign up** asks first: Student or Landlord. Each account is one or the other. Someone who is both uses two emails.
- **List a property** (when logged out) opens Sign up as a landlord.
- **Log in** is the same page for everyone. Landlords go to their dashboard, students go back to the map.
- Students must confirm their email before reviewing. Reviews show first name + last initial (like "Juan D."), one per student per boarding house, and they can edit or delete it.
- Landlord accounts can't write reviews. They reply to reviews on their own boarding houses.
- **Delete account** (in the menu) is for students and landlords only. It asks for the password (or Google sign-in) again, then deletes the account and its data: a student's profile and reviews, or a landlord's profile and verification request. A landlord's boarding houses stay on the map without a landlord until the admin removes or reassigns them.
- Verifier and admin accounts can't be deleted from the website. The admin adds or removes verifiers on the Verify page.
- Student names are saved at `users/{userId}`, landlord names and contact numbers at `landlords/{userId}`. Reviews are at `boardingHouses/{houseId}/reviews/{userId}`.

## Data notes

- Pins from `data.js` are approximate. The `approx` field is `"street"` (placed along the street) or `"area"` (general area). Use the map on the admin page to drag each pin to the exact spot.
- Pin colors: green = rooms available (`rooms` > 0), red = full (`rooms` = 0), black = not updated (`rooms` empty).
- The map uses the standard OpenStreetMap style. For CARTO's cleaner "Voyager" style, get a free key at https://carto.com/basemaps/apikey and put it in `cartoKey` in `js/config.js`.

## Support reports

The Contact page submits support requests to the Firestore `reports` collection. The admin-only Reports page listens for new requests and supports status, priority, assignment, private notes, archive, spam marking, filters, and copying the reporter's contact email. Related listing IDs link to the corresponding map detail (`index.html?house=ID`).

**Firestore security rules are required for this workflow.** Add the following top-level `match` block inside your existing `service cloud.firestore { match /databases/{database}/documents { ... } }` scope, alongside blocks such as `/lists` and `/verifiers`. It uses the `isAdmin()`, `myEmail()`, `text()`, and `filled()` helpers already defined in your rules. Do not replace the rest of your rules.

```text
match /reports/{reportId} {
  // The public support form may create a report, but cannot choose admin fields.
  allow create: if request.resource.data.keys().hasAll([
      'subject', 'category', 'description', 'reporterName', 'reporterEmail',
      'houseId', 'status', 'priority', 'assignedTo', 'internalNotes',
      'archived', 'spam', 'createdAt', 'updatedAt'
    ])
    && request.resource.data.keys().hasOnly([
      'subject', 'category', 'description', 'reporterName', 'reporterEmail',
      'houseId', 'status', 'priority', 'assignedTo', 'internalNotes',
      'archived', 'spam', 'createdAt', 'updatedAt'
    ])
    && filled(request.resource.data.subject, 120)
    && request.resource.data.category in ['Listing issue', 'Account help', 'Safety concern', 'Technical problem', 'Other']
    && filled(request.resource.data.description, 4000)
    && filled(request.resource.data.reporterName, 100)
    && filled(request.resource.data.reporterEmail, 254)
    && text(request.resource.data.houseId, 120)
    && request.resource.data.status == 'not_started'
    && request.resource.data.priority == 'normal'
    && request.resource.data.assignedTo == ''
    && request.resource.data.internalNotes == ''
    && request.resource.data.archived == false
    && request.resource.data.spam == false
    && request.resource.data.createdAt == request.time
    && request.resource.data.updatedAt == request.time;

  // Reporter contact information and internal notes are private to admins.
  allow read: if isAdmin();

  // Admins can update workflow fields, but reporter-submitted content stays immutable.
  allow update: if isAdmin()
    && request.resource.data.diff(resource.data).affectedKeys().hasOnly([
      'status', 'priority', 'assignedTo', 'internalNotes', 'archived', 'spam', 'updatedAt', 'updatedBy'
    ])
    && request.resource.data.status in ['not_started', 'in_progress', 'resolved']
    && request.resource.data.priority in ['low', 'normal', 'urgent']
    && text(request.resource.data.assignedTo, 254)
    && text(request.resource.data.internalNotes, 4000)
    && request.resource.data.archived is bool
    && request.resource.data.spam is bool
    && request.resource.data.updatedAt == request.time
    && request.resource.data.updatedBy == myEmail();

  allow delete: if isAdmin();
}
```

Public report creation can be abused; App Check helps reduce automated submissions but is not rate limiting. Review submissions and consider adding a CAPTCHA or a trusted backend with rate limiting before exposing the form broadly.

### In-app assignment alerts

The admin Reports page highlights reports assigned to the signed-in admin and shows an in-app alert with the current count. The alert updates while the page is open and remains visible after signing in again until the reports are reassigned, archived, or marked as spam. Use the **Assigned to me** filter or **Show my reports** button to view them. This uses the existing Firestore listener; it does not send email or require Cloud Functions, Firebase Extensions, or a billing-plan upgrade.

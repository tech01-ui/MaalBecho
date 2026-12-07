// The help guide: how to make a company page, in very simple English. Static text (no user data), shown at /tools/help.
// Each entry is one section of the guide: { id, title, intro, html }. The page builds the "On this page" list from this array.
// If a button or a field changes in the editor, change its name here too (a test checks that every section and tab name is in the guide).

export const GUIDE = [
  { id: 'start', title: 'Start here', intro: 'What the Digital Catalog is, and what you need before you begin.', html: `
<p>The Digital Catalog makes <b>one web page for your company</b>. Buyers open it, see your products, and call you, message you on WhatsApp or send you an enquiry. It is free.</p>
<p>Your page address will look like this: <b>maalbecho.com/manufacturers/your-company/</b></p>
<h3>The 6 steps</h3>
<ol class="doc-steps">
  <li><b>Sign up</b> and confirm your email.</li>
  <li><b>Quick setup:</b> answer 4 short screens. Your first page is made for you.</li>
  <li><b>Edit your page:</b> change the words, add photos, switch sections on or off.</li>
  <li><b>Put online:</b> press one button. Your page is live.</li>
  <li><b>Share</b> the link on WhatsApp, LinkedIn and Facebook. Print the QR code.</li>
  <li><b>Answer your enquiries</b> and watch your numbers grow.</li>
</ol>
<div class="doc-tip"><b>You cannot break anything.</b> Everything you change is saved as a <b>draft</b> first. Nobody sees a change until you press <b>Put online</b>. You can go back to the live version at any time.</div>
<h3>Keep these ready (about 20 minutes the first time)</h3>
<ul>
  <li>Company name, city and state.</li>
  <li>Phone number and WhatsApp number.</li>
  <li>An email address where you want to get enquiries.</li>
  <li>Your logo (a JPG or PNG picture).</li>
  <li>3 to 6 products, each with a name, one or two lines, and a photo.</li>
  <li>A few lines about your company. Write how long you have worked and what makes you good.</li>
  <li>Photos of your factory or shop (optional, but buyers like them).</li>
</ul>
<p>No photos yet? That is fine. You can start without them and add them later.</p>` },

  { id: 'signup', title: 'Step 1: Sign up', intro: 'Make your account and confirm your email.', html: `
<ol class="doc-steps">
  <li>Open <a href="/tools/signup">the sign up page</a>.</li>
  <li>Fill in only 5 things: your name, mobile number, email, company name and a password.</li>
  <li>Choose a password with <b>at least 8 letters or numbers</b>. Press <b>Show</b> to see what you typed.</li>
  <li>Tick the box to agree to the <a href="/tools/terms">Rules</a> and the <a href="/privacy.html">Privacy Policy</a>. Press <b>Create my page</b>.</li>
  <li>The quick setup opens by itself. (Step 2 below.)</li>
  <li><b>Open your email.</b> We sent you a message called <i>Confirm your email for Maalbecho</i>. Press the button inside it. You can do this later too.</li>
</ol>
<div class="doc-tip">If something is wrong, a red message shows <b>right under that box</b>. Fix it and press <b>Create my page</b> again. If you already have an account, the message gives you a <b>Log in</b> link.</div>
<div class="doc-note"><b>Why confirm the email?</b> You can edit your page without it, but you can only <b>Put online</b> after you confirm. If the email does not come, look in your Spam and Promotions folders. Press <b>Send the link again</b> on the <a href="/tools/app">My page</a> screen or in the editor's <b>% ready</b> list. Typed the wrong email? Change it on your <a href="/tools/profile">Profile</a>.</div>
<div class="doc-note"><b>Your page address is made from your company name</b> (for example <i>sharma-steel-works</i>). If another company already has that name, we add a number. If your company name is in Hindi, Gujarati or another script, we make a short English address for you (for example <i>company-3f2a</i>). You can change the address any time on the <a href="/tools/share">Share</a> page (see <a href="#share">Share your page</a>).</div>
<p>To log in later, type your <b>email or your mobile number</b> and your password. One mobile number can have only one account.</p>
<p>Forgot your password? On the <a href="/tools/login">log in page</a>, press <b>Forgot your password?</b> and we will email you a link.</p>` },

  { id: 'setup', title: 'Step 2: Quick setup', intro: 'Four short screens. They build your first page.', html: `
<p>The quick setup opens right after you sign up. There are 4 screens. A bar at the top shows where you are. You can go <b>Back</b> any time. You only do this once. After that, you use the editor.</p>
<div class="doc-tip"><b>Nothing is lost.</b> If you refresh the page or your internet stops, your answers stay filled in (in the same browser tab).</div>
<h3>Screen 1: About your company</h3>
<table class="doc-table"><tbody>
<tr><th>Company name</th><td>Already filled in. Change it if it is not right.</td></tr>
<tr><th>What does your company do?</th><td>Optional. Choose the closest kind of work. We then show you ideas for the next line.</td></tr>
<tr><th>What do you make or sell?</th><td>One short line. It becomes the big headline of your page. Example: <i>Steel pipes and fittings for builders.</i> Tap an idea to fill it in, then change it.</td></tr>
<tr><th>City and State</th><td>Shown in the top banner, the footer and on Google.</td></tr>
<tr><th>Your logo</th><td>Optional. Press <b>Choose a photo</b>. A square logo looks best.</td></tr>
<tr><th>A main photo</th><td>Optional. Your factory, your best product or your team.</td></tr>
<tr><th>Your story</th><td>Optional. A few lines about your company. If you leave it empty, the About section stays off.</td></tr>
<tr><th>Language of your page</th><td>You can write your page in any language. This choice helps phones and Google read it.</td></tr>
</tbody></table>
<h3>Screen 2: Your products</h3>
<p>Add <b>3 to 6 products</b>. For each one write the name, a short detail (optional) and add a photo (optional). Press <b>+ Add another product</b> for more. No products yet? Press <b>Skip for now</b>.</p>
<h3>Screen 3: How can buyers reach you?</h3>
<table class="doc-table"><tbody>
<tr><th>Phone number</th><td>Buyers tap it to call you. Needed (phone or WhatsApp).</td></tr>
<tr><th>WhatsApp number</th><td>Buyers tap it to message you.</td></tr>
<tr><th>Email for enquiries</th><td>Every new enquiry is emailed here. Use an email you check every day.</td></tr>
<tr><th>Street address</th><td>Optional. Shown in the contact part and the footer.</td></tr>
</tbody></table>
<h3>Screen 4: Choose a look</h3>
<p>Choose one of 3 looks (<b>Clean</b>, <b>Bold</b>, <b>Catalog</b>) and a colour. You can also pick <b>your own brand colour</b>. You can change all of this later.</p>
<p>Press <b>Create my page</b>. The editor opens with your page already made.</p>
<div class="doc-tip"><b>Sections that only had sample text start switched off</b> (Why choose us, Gallery, FAQ and others). That way no sample words go live by mistake. You switch them on when you have written your own words.</div>` },

  { id: 'editor', title: 'Step 3: Tour of the editor', intro: 'Where everything is, and how autosave works.', html: `
<p>Open the editor from the left menu: <b>Edit page</b>. It opens in a new tab, so you do not lose your place.</p>
<h3>The top bar</h3>
<table class="doc-table"><tbody>
<tr><th>← My page</th><td>Go back to your dashboard.</td></tr>
<tr><th>Saved / Saving…</th><td>Your work is <b>saved by itself</b> about a second after you stop typing. You never need a Save button.</td></tr>
<tr><th>% ready</th><td>Shows how complete your page is. Press it to see what is still missing.</td></tr>
<tr><th>Computer / Phone</th><td>Switch the preview between a computer screen and a phone screen. Most buyers use a phone, so look at both.</td></tr>
<tr><th>Open full preview</th><td>Opens your draft as a full page in a new tab. Only you can see it.</td></tr>
<tr><th>Put online</th><td>Puts your page online. See <a href="#deploy">Put online and update</a>.</td></tr>
<tr><th>Help</th><td>Opens this guide in a new tab.</td></tr>
<tr><th>Your round icon</th><td>Profile, and Log out.</td></tr>
</tbody></table>
<h3>The two sides</h3>
<ul>
  <li><b>Left side:</b> where you change things. It has 4 tabs: <b>Sections</b>, <b>Company details</b>, <b>Look</b> and <b>Search and share</b>.</li>
  <li><b>Right side:</b> the live preview. It changes a moment after you type.</li>
  <li><b>On a phone:</b> you see two tabs at the top, <b>Edit</b> and <b>Preview</b>. Tap to switch.</li>
</ul>
<div class="doc-tip"><b>Photos:</b> press <b>Choose a photo</b>, pick a file, and wait for the small picture to appear. You can use JPG, PNG, WebP or GIF, up to 10 MB each. Big photos are made smaller for you, so pages stay fast on phones.</div>` },

  { id: 'sections', title: 'The Sections tab', intro: 'Switch sections on and off, move them, and edit each one.', html: `
<p>Your page is a list of <b>sections</b>, from top to bottom. Each section is a card in the <b>Sections</b> tab.</p>
<h3>What you can do with a section</h3>
<table class="doc-table"><tbody>
<tr><th>Edit it</th><td>Press the name of the section. It opens, and you see its fields.</td></tr>
<tr><th>Switch it on or off</th><td>Use the round switch on the right of the card. An <b>off</b> section is not on your live page, but its words are kept.</td></tr>
<tr><th>Move it</th><td>Press the up or down arrow on the card.</td></tr>
<tr><th>Change its background</th><td>Open the card. At the bottom choose <b>Section background</b>: <b>Automatic</b> (white and light, one after another), <b>White</b>, <b>Light</b>, <b>Dark</b> or <b>Accent colour</b> (your brand colour).</td></tr>
<tr><th>Add a new one</th><td>Press <b>+ Add a section</b> at the bottom of the list and choose a type.</td></tr>
<tr><th>Delete it</th><td>Open the card and press <b>Delete this section</b>. If you only want to hide it, use the switch instead.</td></tr>
</tbody></table>
<div class="doc-note">Some sections can only be used once: <b>Top banner</b> and <b>Contact and enquiry form</b>. Lists inside a section (for example your products) have their own <b>↑ ↓</b> arrows and <b>+ Add</b> buttons.</div>

<h3 id="sec-hero">Top banner</h3>
<p>The first thing a buyer sees. Write a strong headline and choose how it looks.</p>
<table class="doc-table"><tbody>
<tr><th>Headline</th><td>One line. Say what you make and for whom. Example: <i>Strong steel tubes, delivered on time across India.</i></td></tr>
<tr><th>A few words under it</th><td>One or two lines. Example: where you are, how long you have worked.</td></tr>
<tr><th>Button text</th><td>The main button. Example: <i>Get a free quote</i>. It opens your enquiry form.</td></tr>
<tr><th>Layout</th><td><b>Text and photo side by side</b>, <b>Photo as the background</b> or <b>Text only</b>.</td></tr>
<tr><th>Position of the text and buttons</th><td><b>Left</b>, <b>Centre</b> or <b>Right</b>.</td></tr>
<tr><th>Main photo</th><td>For side by side use a photo about <b>1200 x 900</b> pixels. For a background use a wide photo about <b>1920 x 1080</b> pixels.</td></tr>
<tr><th>Photo on the</th><td>Only for side by side. <b>Right</b> puts the photo on the right. <b>Left</b> puts it on the left (this is the reverse).</td></tr>
<tr><th>Photo size</th><td>Only for side by side: <b>Small</b>, <b>Medium</b> or <b>Large</b>.</td></tr>
<tr><th>Darkness over the photo</th><td>Only for a background photo. Makes the white words easy to read: <b>Light</b>, <b>Medium</b> or <b>Dark</b>.</td></tr>
<tr><th>Banner height</th><td>Only for a background photo: <b>Compact</b>, <b>Standard</b> or <b>Tall</b>.</td></tr>
<tr><th>Show the WhatsApp button</th><td>Choose <b>Yes</b> or <b>No</b>.</td></tr>
</tbody></table>
<div class="doc-tip">Options that do not fit your choice are hidden. For example, <i>Darkness</i> only shows when you choose <i>Photo as the background</i>. With no photo, the banner still looks good.</div>

<h3 id="sec-about">About us</h3>
<p>Tell your story: when you started, what you do well, who you serve. Leave a <b>blank line</b> between paragraphs. You can add a <b>Year started</b> and a <b>Photo</b>, and choose if the photo is on the left or the right. Without a photo, the heading is on the left and your words are on the right.</p>

<h3 id="sec-numbers">Numbers</h3>
<p>2 to 4 big numbers that build trust. Example: <i>20+ years of experience</i>, <i>1,200+ happy customers</i>, <i>28 states served</i>. Write the number in the first box and its meaning in the second.</p>

<h3 id="sec-products">Products</h3>
<p>Your product cards. Each card has a name, a short detail, an optional price and a photo. Every card has an <b>Enquire</b> button. When a buyer presses it, a small form opens with that product already filled in.</p>
<ul>
  <li><b>Button text:</b> change <i>Enquire</i> to <i>Get price</i> or any word you like.</li>
  <li><b>Products in a row:</b> 2, 3 or 4 on a computer. Phones always show 1 or 2.</li>
  <li><b>Photo shape:</b> <b>Wide</b> or <b>Square</b>. Use photos of the same shape for a neat look.</li>
  <li>You can add up to 24 products.</li>
</ul>

<h3 id="sec-why">Why choose us</h3>
<p>3 to 6 strong points. Example: <i>Tested every batch</i>, <i>Fair price</i>, <i>Fast dispatch</i>. Choose the <b>Style</b>: <b>Numbers</b> or <b>Ticks</b>.</p>

<h3 id="sec-gallery">Photo gallery</h3>
<p>Up to 12 photos of your factory, machines, work or finished goods. Add a short description under each photo (it helps Google). Choose how many photos are in a row.</p>

<h3 id="sec-proof">Certificates and clients</h3>
<p>Logos of your clients and pictures of your certificates (up to 12). Write a name under each. Logos are shown in grey and turn to colour when a mouse goes over them.</p>

<h3 id="sec-testimonials">Customer words</h3>
<p>Up to 6 real quotes from real customers. Write what they said, their name, and their company or city. <b>Only use words your customer really said.</b></p>

<h3 id="sec-faq">Questions and answers</h3>
<p>Up to 10 questions that buyers often ask. Example: <i>What is the minimum order?</i>, <i>Do you deliver across India?</i>. Good answers save you phone calls.</p>

<h3 id="sec-text">Free text</h3>
<p>A heading and some text, for anything else: your payment terms, your delivery areas, a notice.</p>

<h3 id="sec-contact">Contact and enquiry form</h3>
<p>Shows your phone, WhatsApp, email and address, a <b>Get directions</b> button (if you added a map link), and the <b>enquiry form</b>. This is how buyers write to you, so keep it on.</p>
<ul>
  <li><b>Heading</b> and <b>Short text above the form</b>: your own words.</li>
  <li><b>Form button text:</b> the words on the Send button.</li>
  <li><b>Offer a brochure (PDF) to download:</b> choose <b>Yes</b> and a <b>Download our brochure</b> section appears just above the footer. See <a href="#brochure">Brochure</a>.</li>
</ul>
<div class="doc-note"><b>What if I switch the Contact section off?</b> Then there is no form. The <i>Get a quote</i> and <i>Enquire</i> buttons open WhatsApp (or a phone call) instead, so a button never does nothing. We do not ask you for an enquiry email in this case.</div>` },

  { id: 'company', title: 'The Company details tab', intro: 'Your name, contacts, logo and links.', html: `
<p>These details show in the top bar, the contact part and the footer. Change them in the <b>Company details</b> tab.</p>
<table class="doc-table"><tbody>
<tr><th>Company name</th><td>Shown in the top bar, the footer, and on Google.</td></tr>
<tr><th>What you make or sell (one line)</th><td>Shown in the footer and on search results.</td></tr>
<tr><th>Logo</th><td>Shown in the top bar and on your share picture.</td></tr>
<tr><th>Phone number</th><td>Buyers tap it to call you.</td></tr>
<tr><th>WhatsApp number</th><td>Buyers tap it to message you. It shows as a green WhatsApp button.</td></tr>
<tr><th id="whatsapp-message">WhatsApp message</th><td>The first words a buyer sends when they tap a WhatsApp button. It is typed for them, and they can change it. Write <b>{company}</b> where your company name should go. Example: <i>Hello {company}, I saw your page and I need a quote.</i> If you leave it empty, we use <i>Hello</i> and your company name.</td></tr>
<tr><th>Email for enquiries</th><td>Every new enquiry is emailed here.</td></tr>
<tr><th>Street address, City, State, PIN code</th><td>Shown in the contact part and the footer. The PIN code (6 numbers) helps Google show your page to buyers near you.</td></tr>
<tr><th>Google Maps link</th><td>Open your place in Google Maps, press <b>Share</b>, copy the link and paste it here. Buyers get a <b>Get directions</b> button.</td></tr>
<tr><th>Your website, LinkedIn, Facebook, Instagram, YouTube</th><td>Optional. Links must start with <b>https://</b>. They show in the footer.</td></tr>
</tbody></table>
<div class="doc-note">Phone numbers can have spaces and a + sign. Indian 10-digit numbers work without the country code.</div>` },

  { id: 'look', title: 'The Look tab', intro: 'Choose a look, your brand colour and the language.', html: `
<h3>Look</h3>
<ul>
  <li><b>Clean:</b> light and simple.</li>
  <li><b>Bold:</b> a dark top banner and strong colour.</li>
  <li><b>Catalog:</b> made for many products. Cards are closer together.</li>
</ul>
<h3>Colour</h3>
<p>Choose one of the 6 ready colours, <b>or use your own brand colour</b>: press the colour box and pick a colour, or type a colour code like <b>#1d5fa8</b>. The colour is used for buttons, icons and small highlights. We make the words on buttons white or dark by themselves, so they are always easy to read.</p>
<h3>Language of your page</h3>
<p>You can write your page in <b>any language</b>, for example Hindi, Gujarati or Tamil. This setting only helps phones and Google read your page correctly. We do not translate your words.</p>
<div class="doc-note"><b>Brochure and Hindi:</b> the PDF brochure can only be made when the page words use English letters. If your page is in Hindi or another script, the brochure section is not shown.</div>` },

  { id: 'seo', title: 'The Search and share tab', intro: 'What people see on Google and when you share the link.', html: `
<p>At the top you see your <b>Search score</b> (0 to 100) and a short list of checks. Every check that is not done tells you what to do. Under it you see <b>how your page can look on Google</b>. It changes while you type.</p>
<table class="doc-table"><tbody>
<tr><th>Main search words</th><td>What a buyer would type in Google to find you. Example: <i>MS pipes manufacturer in Pune</i>. Use these words in your page title, description and top banner.</td></tr>
<tr><th>Page title</th><td>The blue line on Google. Up to 70 letters, 30 to 65 is best. Put your main search words first, then your company name. Example: <i>MS pipes manufacturer, Pune | Sunrise Steel Tubes</i>. Press <b>Write it for me</b> for a ready title.</td></tr>
<tr><th>Short description</th><td>The grey lines under the title. 70 to 160 letters is best (Google cuts longer text). Say what you make, where, and why buyers should call you. <b>Write it for me</b> works here too.</td></tr>
<tr><th>Other search words</th><td>Optional. Other words buyers may use, with a comma between them. Example: <i>GI pipes, SS tubes, hollow sections</i>. Up to 10.</td></tr>
<tr><th>Where do you sell?</th><td>All of India, your state, your city, or also other countries. It tells Google where your buyers are.</td></tr>
<tr><th>Share picture</th><td>Optional. The picture people see when your link is shared on WhatsApp, LinkedIn or Facebook. Best size 1200 x 630 (wide). If you leave it empty, we use your top banner photo, or make a neat card with your company name. You see a preview of the shared link.</td></tr>
<tr><th>Show my page on Google</th><td><b>Yes</b> for almost everyone. Choose <b>No</b> only if the page is just for people you send the link to.</td></tr>
</tbody></table>
<div class="doc-tip"><b>Also helps Google:</b> a description on every photo, your <b>PIN code</b> under Company details, enough text (150 words or more), and a <b>Questions and answers</b> section. Google can take a few days to show a new page.</div>` },

  { id: 'deploy', title: 'Put online and update', icon: '', intro: 'Put your page online, and change it later.', html: `
<h3>Before you put it online the first time: the % ready list</h3>
<p>Press the <b>% ready</b> button. It shows what is done (✓) and what is missing. Each missing item is marked <b>Needed</b> (red) or <b>Optional</b> (grey). Only the Needed ones stop your page from going online.</p>
<table class="doc-table"><thead><tr><th>Item</th><th>Needed?</th></tr></thead><tbody>
<tr><td>Company name</td><td>Needed</td></tr>
<tr><td>A headline in the Top banner</td><td>Needed (only while the Top banner is on)</td></tr>
<tr><td>At least 1 product</td><td>Needed (only while Products is on)</td></tr>
<tr><td>Phone or WhatsApp number</td><td>Needed</td></tr>
<tr><td>Email for enquiries</td><td>Needed (only while Contact and enquiry form is on)</td></tr>
<tr><td>Change the example text</td><td>Needed (only for sections that are on)</td></tr>
<tr><td>Email confirmed</td><td>Needed</td></tr>
<tr><td>3 or more products, a logo, a photo in the Top banner</td><td>A good idea, not needed</td></tr>
</tbody></table>
<div class="doc-note"><b>Example text.</b> A new section starts with example words, like <i>Write your answer here.</i> or <i>200+ happy clients</i>. The section shows a small orange label <b>Example text: write your own</b>. Write your own words, or switch the section off. Your page cannot go online with example text, so buyers never see it.</div>
<div class="doc-tip"><b>A rule only counts while its section is on.</b> If you switch the Products section off, we do not ask for products. If you choose a <i>Text only</i> banner, we do not ask for a banner photo.</div>
<h3>Put online</h3>
<ol class="doc-steps">
  <li>Press <b>Put online</b> in the top bar.</li>
  <li>If something needed is missing, the % ready list opens. Fix those items and press <b>Put online</b> again.</li>
  <li>A box shows your page address. Press <b>Put online now</b>.</li>
  <li>You see <b>Your page is live!</b> with your link. Press <b>Open my page</b> to look at it, or <b>Share…</b>.</li>
</ol>
<h3>Change your live page later</h3>
<ol class="doc-steps">
  <li>Open the editor and change what you want. It saves by itself as a <b>draft</b>. The live page does not change yet.</li>
  <li>The button now says <b>Update live page</b>. Press it, then <b>Put online now</b>.</li>
</ol>
<table class="doc-table"><tbody>
<tr><th>Discard changes</th><td>Shows when you have changes that are not live. It throws them away, and your draft becomes the same as the live page again.</td></tr>
<tr><th>Take offline</th><td>On your <a href="/tools/app">My page</a> screen. It takes your page offline. Your draft is kept. Press Put online again to bring it back.</td></tr>
<tr><th>Live ✓</th><td>The button shows this when the live page is up to date.</td></tr>
</tbody></table>` },

  { id: 'share', title: 'Share your page', intro: 'Get buyers to your page.', html: `
<p>Open <a href="/tools/share">Share</a> in the left menu (it works after you put it online).</p>
<ul>
  <li><b>Copy link:</b> paste it anywhere.</li>
  <li><b>WhatsApp, LinkedIn, Facebook, X, Email:</b> one tap opens that app with your message ready. Each button adds a small tag to the link. Later, your numbers show which one brought visitors.</li>
  <li><b>QR code:</b> download the <b>PNG</b> picture for visiting cards, boxes and banners. Give the <b>SVG</b> file to your printer for sharp printing. Buyers scan it with a phone camera.</li>
</ul>
<h3 id="address">Change your page address</h3>
<p>At the bottom of the Share page, under <b>Your page address</b>, type a new address and press <b>Save address</b>. Use English letters, numbers and dashes, for example <i>sharma-steel-works</i>.</p>
<ul>
  <li>If your page is already online, <b>the old link keeps working</b>: it sends people to the new address. So links you already shared do not break.</li>
  <li>The QR code changes with the address. <b>Print the new QR code</b>.</li>
  <li>Some words are kept by Maalbecho (like <i>admin</i> or <i>tools</i>), and an address used by another company cannot be taken. We then suggest a free one.</li>
</ul>
<h3 id="brochure">Brochure (PDF)</h3>
<p>If you chose <b>Yes</b> for <i>Offer a brochure</i> in the Contact section, your page has a <b>Download our brochure</b> section just above the footer.</p>
<ol class="doc-steps">
  <li>The buyer types their name and phone number.</li>
  <li>A PDF downloads at once. It has your cover, story, products and contact details, with a QR code.</li>
  <li><b>You get the buyer as a new enquiry.</b></li>
</ol>
<p>You can change the section heading and text in the Contact section. To see your own brochure, open <b>Share</b> and press <b>See my brochure</b>.</p>
<div class="doc-note">The brochure needs: the Contact section on, the brochure switch on <b>Yes</b>, at least one product, and page words in English letters.</div>
<h3>Ideas to get more visitors</h3>
<ul>
  <li>Put the link in your WhatsApp status, your email signature and your LinkedIn page.</li>
  <li>Send the link to buyers who ask for your catalogue. It is better than a heavy PDF.</li>
  <li>Print the QR code on your visiting card, boxes and shop board.</li>
</ul>` },

  { id: 'enquiries', title: 'Enquiries and numbers', intro: 'See who wrote to you, answer them, and track your results.', html: `
<h3>How an enquiry reaches you</h3>
<ol class="doc-steps">
  <li>A buyer presses <b>Get a quote</b> or a product's <b>Enquire</b>. A small form opens. They type their name, phone, and a message.</li>
  <li>You get <b>an email</b> at once (to the Email for enquiries).</li>
  <li>The enquiry is also kept in <a href="/tools/leads">Enquiries</a>. The left menu shows a number for the new ones.</li>
</ol>
<h3>The Enquiries page</h3>
<ul>
  <li><b>Top numbers:</b> all enquiries, new, last 7 days, and won.</li>
  <li><b>Tabs and filters:</b> All, New, Contacted, Won. You can also search, and filter by where it came from and by time.</li>
  <li><b>Quick buttons:</b> the phone button calls the buyer. The green button opens WhatsApp with a message ready.</li>
  <li><b>Status:</b> choose <b>New</b>, <b>Contacted</b> or <b>Won</b>. Update it so you never forget who you called.</li>
  <li><b>View:</b> opens everything the buyer sent. You can call, WhatsApp, copy the phone number, reply by email, change the status and write a <b>private note</b> (for example <i>called Monday, wants 500 pieces</i>). Only you can see the note. Use <b>Previous</b> and <b>Next</b> to move between enquiries.</li>
  <li><b>Download CSV:</b> opens in Excel or Google Sheets. It uses the filters you chose.</li>
</ul>
<div class="doc-tip"><b>Answer fast.</b> A buyer who gets an answer in one hour is much more likely to buy than one who waits a day.</div>
<h3>Your numbers</h3>
<p>On <a href="/tools/app">My page</a> you see the last 30 days: <b>visits</b>, <b>call and WhatsApp taps</b>, <b>enquiries</b> and <b>brochure downloads</b>. You also see <b>where visitors came from</b> (for example whatsapp or linkedin). Robots and search engines are not counted.</p>` },

  { id: 'account', title: 'Your account', intro: 'Profile, email and password.', html: `
<p>Open <a href="/tools/profile">Profile</a> from the left menu or from your round icon at the top right.</p>
<table class="doc-table"><tbody>
<tr><th>Your name and phone</th><td>Change and press <b>Save details</b>. Your round icon shows your initials.</td></tr>
<tr><th>Change email</th><td>Type the new email and your password. We send a link to the <b>new</b> address. Open it to confirm.</td></tr>
<tr><th>Change password</th><td>Type your current password and the new one (at least 8 letters or numbers). You will be logged out everywhere and you log in again.</td></tr>
</tbody></table>
<p>The company details (logo, phone, address) are not here. Change them in the editor, in <b>Company details</b>.</p>` },

  { id: 'tips', title: 'Tips for a page that gets enquiries', intro: 'Simple things that work.', html: `
<ol class="doc-steps">
  <li><b>Write a clear headline.</b> A buyer should understand what you sell in 3 seconds.</li>
  <li><b>Use real photos.</b> Clear, bright photos of your products and your factory build trust. Use the same shape for all product photos.</li>
  <li><b>Show prices or a range</b> when you can. Buyers like to know before they call.</li>
  <li><b>Add Numbers and Customer words.</b> Years of work, number of clients and real quotes make buyers feel safe.</li>
  <li><b>Answer common questions</b> in the Questions section: minimum order, delivery, payment.</li>
  <li><b>Look at the Phone preview.</b> Most buyers open your link on a phone.</li>
  <li><b>Keep it short.</b> Switch off sections you do not need.</li>
  <li><b>Answer every enquiry the same day.</b></li>
</ol>` },

  { id: 'help', title: 'Problems and answers', intro: 'If something does not work, look here first.', html: `
<h3>I cannot press Put online / Put online opens a list</h3>
<p>Press <b>% ready</b>. The items with an empty circle that are <b>needed</b> must be done. Most often it is the phone number, the enquiry email, a product, or <b>Email confirmed</b>.</p>
<h3>The confirmation email did not come</h3>
<p>Look in Spam or Promotions. On <a href="/tools/app">My page</a> press <b>Send the link again</b>. Check that your email is spelled right in <a href="/tools/profile">Profile</a>.</p>
<h3>My photo did not upload</h3>
<p>Use a JPG, PNG, WebP or GIF under 10 MB. If your internet is slow, wait for the small picture to appear before you do anything else. If you see <i>You have used all your photo space</i>, remove photos you do not use.</p>
<h3>My changes are not on the live page</h3>
<p>Changes are saved as a draft. Press <b>Update live page</b> and then <b>Put online now</b>.</p>
<h3>I made a mistake</h3>
<p>If you have not put it online yet, change it back in the editor. If your live page is fine and your draft is wrong, press <b>Discard changes</b>.</p>
<h3>The brochure section is missing</h3>
<p>Check four things: the Contact section is on, <i>Offer a brochure</i> is <b>Yes</b>, you have at least one product, and your page words use English letters.</p>
<h3>A button on my page does nothing</h3>
<p>With the Contact section on, the buttons open the enquiry form. With it off, they open WhatsApp or a call. If you have neither a WhatsApp number nor a phone number, add one in <b>Company details</b>.</p>
<h3>My page says Stopped</h3>
<p>The Maalbecho team stopped your page. We email you the reason. Reply to that email and we will help you.</p>
<h3>I forgot my password</h3>
<p>Press <b>Forgot your password?</b> on the <a href="/tools/login">log in page</a>.</p>
<h3>I want to delete a section, a photo or an enquiry</h3>
<p>Section: open its card and press <b>Delete this section</b>. Photo: press <b>Remove</b> under it. Enquiry: open it with <b>View</b> and press <b>Delete</b>.</p>` },
];

/** Only shown to the Maalbecho team. */
export const TEAM_GUIDE = { id: 'team', title: 'For the Maalbecho team', intro: 'How to look after the companies, enquiries and reports.', html: `
<p>You see these tools because your account is an <b>admin</b>. They are in the left menu under <b>Maalbecho team</b>.</p>
<table class="doc-table"><tbody>
<tr><th>Companies</th><td>All companies. Search by company, page address, owner, email or phone, and filter by Live, Draft or Stopped. Press a company to see its owner, visits, enquiries, reports and history.</td></tr>
<tr><th>Stop a page</th><td>Open the company, write the <b>reason</b> (the owner reads it) and press <b>Stop this page</b>. The page goes offline at once and the owner gets an email. The owner cannot put it online until you turn it on.</td></tr>
<tr><th>Turn on again</th><td>Open the stopped company and press <b>Turn on again</b>. If it had a live copy, it is live at once. If not, it goes back to draft. The owner gets an email.</td></tr>
<tr><th>Block an account</th><td>Logs the owner out everywhere, takes the page offline and stops login. You cannot block yourself or another admin. <b>Unblock</b> lets them log in again, but the page stays stopped until you turn it on.</td></tr>
<tr><th>All enquiries</th><td>Every enquiry sent through any company page, newest first. Search by buyer, phone, email, product or company, and filter by status.</td></tr>
<tr><th>Reports</th><td>Messages from the <i>Report this page</i> link at the bottom of every page. Open the company, decide what to do, then press <b>Mark as done</b>.</td></tr>
</tbody></table>
<div class="doc-note"><b>Make a new admin:</b> the person signs up first. Then run this on the server: <code>node catalog/cli.mjs make-admin their@email.com</code>. They must log out and in again.</div>
<div class="doc-tip">Every action you take is saved in the history of the company (who, what, when).</div>` };

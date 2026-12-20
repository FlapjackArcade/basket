# Basket

Everything you need to get, in one fun list that lives only on your phone: toiletries, groceries, the kids' weekend meals, school lunches, snacks, clothes, and detailing supplies.

No accounts and no servers. Your list is saved in this browser on this phone (IndexedDB with a localStorage copy). Nothing is sent anywhere.

## What it does

- **Quick add:** type what you need in the bar at the bottom. Basket guesses the section (shampoo goes to Toiletries, microfiber towels to Detailing, goldfish to Snacks) and you can tap another one. It remembers when you move something.
  - `2 milk` or `milk x2` sets how many.
  - `face wash!` puts it on the Don't forget note.
  - `clay bar $25` notes about what it costs, and the header adds it up.
  - Commas add several at once: `eggs, bread, bananas`.
  - Amounts stay with the thing: `2 lb ground beef`, `1/2 gal milk` or `a dozen eggs` is one line with the amount next to it (lb, oz, kg, g, gal, dozen, qt, pt, L, ml). The same amount twice adds up.
  - Paste a list (one thing per line, like a copy from Morning Prep) and Basket shows each line as its own item to confirm first. Untick what you don't want, repeats are merged, things already on the list are left as they are unless you tick them, and one Undo puts everything back. If pasting into the bar doesn't come through on a phone, tap **Paste a list** for a bigger box.
- **Talk a list:** tap **🎙️ Talk a list** and say everything at once, like "milk, two pounds of ground beef, paper towels and a clay bar". Basket splits it on pauses, commas, "and" and "also", keeps amounts like 2 lb, and sorts each thing into its section with its own word list. Anything it doesn't know goes in **❔ Unknown**; tap **Sort these** there later and Basket remembers where each one goes. You see it all first, and one Undo puts it back. Where Safari's speech recognition isn't available, the box works with the 🎤 on the iPhone keyboard.
- **Buy again:** things you've put away come back as one-tap chips when you start typing.
- **Sections:** Groceries, Snacks, School lunches, Toiletries, Home & cleaning, Clothes, Kids' stuff, Detailing and Other, each on its own notepad page. Empty ones tuck away as small chips. Rename, recolor, reorder or add your own in More > Sections. Detailing things are due in 2 weeks by default.
- **Check off:** tap a line and it gets crossed out, then drops into the basket up top. Hold a line to edit it (how many, section, need-by day, don't forget, note, price).
- **The basket:** tap it to see what you've got. Put it all away clears them and teaches Buy again.
- **Meals:** the next 8 days, with school lunch and dinner on weekdays, snacks on Friday, and breakfast, lunch, dinner and snacks on the weekend. Tap a spot, pick a meal or an idea, and what's missing goes on your list, tagged with the day. Every meal you plan is saved for one tap next time. Only what you don't have goes on the list: things already on it or in the basket are counted, not added again, and **Have it** marks anything already at home. A meal says all set only when every ingredient is bought, in the basket or marked Have it.
- **Shop:** a shopping trip view with big lines, a progress bar and the stops you're making. Send the list as text from there.
- **Moving:** in More, tap **Moving** to start a moving plan. Things to buy for the move (boxes, tape, bubble wrap) go in their own 🚚 Moving section, left off the weekly shopping trip and the budget estimate unless you turn them on. Things to pack are a checklist by room with a progress bar, a move-out day with a countdown, and a starter list if you want one. Putting the plan away keeps both lists.
- **Record the receipt:** after checkout, Shop shows **🧾 Record the receipt**. Type what you paid and copy it (or save a file) for Envelopes. Envelopes uses the real total in place of the estimate you sent, and counts the shop once even if it's sent twice. Only the total, the day and how many things leave Basket; names and notes stay here. Recent receipts can be copied again.
- **Supplies from Home Base:** when Home Base copies or saves its low supplies list, paste it in the add bar (or More > Supplies from Home Base, which also opens the file). You see each one first. They land in Detailing; anything already on the list is reused and set to the larger count, never doubled, things already in the basket are left alone, and the same list twice changes nothing. One Undo puts it all back.
- **Look:** pull down or tap the small tab at the top for day and night (hold for auto), themes (Paper bag, Legal pad, Market, Fresh mint, each with a night version), Simple mode and sound. Sounds are low, soft and warm.

## Hosting

GitHub Pages, from the `main` branch, root folder. It works offline once it's opened, and it updates itself: every release bumps `VERSION` in `sw.js` and `app.js`, and the phone switches to the new version the next time the app is opened.

## Install on iPhone

Open the site in Safari, tap Share, then **Add to Home Screen**. Use that icon from then on: Safari and the Home Screen app keep separate storage on iPhone. Save a backup file now and then from More.

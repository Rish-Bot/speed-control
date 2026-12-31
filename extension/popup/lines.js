// One line per saved minute, 1 to 60. Kept short so each fits on one line.
const LINES = `🌬️ Time for a few deep breaths.
🪥 You could’ve brushed your teeth.
🍵 Your tea could’ve steeped.
🎵 That’s one good song.
🤸 A full stretch, head to toe.
🪴 Plants could’ve been watered.
💌 A kind message, written and sent.
🥚 You could’ve boiled an egg.
🍝 Your pasta is nearly done.
🚶 A walk around the block.
🧹 A quick room tidy, done.
☕ Coffee made and enjoyed.
📖 A few pages of a good book.
🧺 Laundry folded. Neatly!
🧘 A calm little meditation.
🍳 Breakfast is served.
🚿 A shower with time to sing.
🐕 The dog got a happy stroll.
✏️ A doodle worth keeping.
🍚 A pot of rice is ready.
📞 A catch-up call with a friend.
🥗 A fresh salad, chopped.
🚲 A breezy bike ride.
📓 Your journal got a page.
🍅 One solid focus session.
🌅 You caught a whole sunset.
🧩 Puzzle pieces found homes.
🥞 Pancakes for everyone.
🗂️ That messy drawer is sorted.
😴 A power nap, dreams included.
🎸 A real guitar practice.
🌱 Some new seeds planted.
🗣️ A language lesson, done.
🍲 Soup is simmering nicely.
🎨 A small painting has begun.
🛒 A grocery run, finished.
🧠 Something new, learned.
🪟 Windows so clean they vanish.
📷 A little photo walk.
🍪 Cookies, baked and cooling.
💪 A proper workout snack.
🧶 Rows and rows of knitting.
🚴 A long, happy pedal.
🍕 Homemade pizza is close.
🏃 A workout, done and dusted.
🧁 Cupcakes, frosting and all.
🌳 A slow stroll in the park.
🎲 A whole board game round.
🛠️ That wobbly chair is fixed.
🍛 A home-cooked dinner.
📚 A big chunk of a chapter.
🚗 A little road trip.
🧼 The kitchen sparkles.
🪁 Kite flying till the wind quit.
✉️ A real letter, posted.
🦆 The ducks enjoyed your visit.
🎹 Almost a whole piano lesson.
🏊 A swim, plus drying off.
🌌 Stargazing with no rush.
🏅 A whole hour. Take a bow!`.split('\n');
const lineFor = min => min < 1 ? '🥚 Your egg is waiting.'
  : min <= 60 ? LINES[min - 1]
  : `⏳ Over ${Math.floor(min / 60)} hour${min >= 120 ? 's' : ''} back. Wow!`;

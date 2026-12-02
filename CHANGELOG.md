<!-- LAST_COMMIT: 4f11889f7f8511e2d8f4f2927608f24e00fe08b5 -->

## [2026-12-02]

Your rules can now play sounds, and any variable can be a "random" one that rolls a new number every turn, so things in your game can happen by chance. When you publish a game, it stays exactly the way you published it until you choose to update it, you can thank friends who helped in a Credits line, and you decide whether other players may copy it. Codako also works better on iPads, and lots of little bugs in recording rules, saving, and playing games are fixed.

### Added

- **Play Sound action**: Rules can play a sound from a built-in library of game sounds, an uploaded MP3, or a recording made with the microphone (uploading and recording need an account). Sounds play reliably on iPad and are loaded when a game opens.
- **Random variables**: Any character, level, or World variable can be made random from the Variables panel's + menu. It rolls a new whole number from its range at the start of every tick, and every rule that tick sees the same roll. The range is edited right in the variable box ("1 🎲 10"), conditions show it ("Hero Random 🎲 1–10 < 6"), and dropping one into a rule starts the check at about half the time. Games that used the old dice condition are converted automatically.
- **Published games stay put**: A published game keeps playing the version that was published until its author updates it. My Games and the editor play the latest save with an "under construction" banner, and authors see their published game on Public Games and their profile.
- **Credits**: Publishing has an optional Credits field ("Ben and Marcus"), shown on the game's page above who published it and editable from the play page.
- **Copy permission**: A "Let other players copy this game" checkbox in the Publish dialog and on the play page. Players who already copied a game are asked before making a second copy.
- **New version banner**: Pages left open offer to reload when a new release of Codako is out (except in the editor, so no work is interrupted).
- **iPad Home Screen app**: On iPad, the editor suggests adding Codako to the Home Screen, where it opens full screen without being knocked out by swipes or the keyboard. Includes proper full-size app icons.
- **Touch-friendly variable boxes**: On touchscreens, variable boxes have a striped grip along the top for dragging, and number boxes bring up the number keyboard.
- The appearance menu shows each appearance's name, so look-alike pictures can be told apart.
- A rule's "Set Current Level" action has a level picker, so the level can be changed without re-recording.
- The before picture's Appearance, Horizontal, and Vertical boxes can be dragged into conditions.
- A new appearance starts as a copy of the one the selected actor is showing, and that appearance is highlighted.
- **Parents section**: New How It Works, The Ideas Behind Codako, and Codako & AI pages, a rewritten FAQ, and draft Privacy Policy and Terms of Use, later edited to be calmer and easier to read.

### Changed

- The home tiles now read Create a Game, My Games, Public Games, and Learn Codako ("Play Games" became "Public Games", matching the page heading and the Publish dialog). "Create your own games" now appears on the home page too.
- New games and new levels start without wrapping around the edges.
- Players always start on a game's first level, while the editor reopens on the level the author left off on.
- Published games play at the speed they were made at.
- Each key tap counts once, for the next tick only. Keys typed into dialogs no longer reach the game, and Escape only goes to the game while it's playing.
- Signing in now uses a secure session instead of a saved password. If a saved login stops working (for example after changing the password elsewhere), you're asked to sign in again instead of seeing connection errors.
- Unpublished games and unsaved drafts are private to their owner, and a published remix no longer reveals an unpublished game it came from.
- Nicknames can't contain "@", so kids don't accidentally make their email address public.
- Character variable labels on the stage are larger, stay inside the stage, and sit under the editor's overlays.
- The recording panel's conditions and actions lists use more of a tall window; the Library and Appearances panels keep one height; the Variables tab's Level and World pills stay on one row.
- Pressing and dragging in the editor no longer selects text by accident.
- The sound button sits as an icon next to Turn, and the Turn buttons dropped their "…".
- Draw with AI, Edit with AI, and AI backgrounds use a newer image model, and removing a drawing's background is more reliable.
- The server now runs on Node 26.

### Removed

- The dice button in the recording toolbar (replaced by random variables).
- Fullscreen mode on iPad (replaced by the Home Screen app).

### Fixed

- Draw with AI and AI backgrounds stopped working after OpenAI retired its old image model.
- AI drawings kept squares of leftover background, or had sprites that filled the picture erased.
- Clicking a random variable's box while recording could pin its roll with a hidden action; actors created mid-tick now get a roll right away.
- Older games with numeric variables or dice conditions crashed when played.
- Rewind stopped short after 250 ticks, didn't go back to a level a rule switched away from, and replayed old key presses.
- Levels and variables come back in a stable order after a reload (Level 2 no longer lists before Level 1).
- Two stacked actors of the same character no longer get moved by each other's rules.
- Recording rules: the after picture stays on the rule's own level; World variable changes in the after picture are recorded; the before picture shows the appearance a condition asks for; the suggested rule name is kept instead of "Untitled Rule"; stamping into a nested rule box adds the rule once; the don't-care tool no longer jumps back to the pointer; the rule frame's handles stay grabbable over a selected actor; switching a Turn action between "to" and "by" keeps its result; "starts with" appearance conditions show the appearance's name.
- Dropping a variable onto a rule row or a Set Current Level action no longer adds broken actions.
- Characters dragged from the library land under the cursor and stay on the stage when let go near an edge.
- Saving: a game is marked unsaved only when it really changes; games with rule boxes keep their playback speed; drafts are offered correctly after a save; a variable edited after playing is kept; a game is saved as it was before it was played; never-saved games whose draft needed updating open again.
- The browser tab's title updates when a game is renamed, and Current Level shows its name in read-only World variables.
- A random variable's range pill displays correctly in the Rules list.
- Switching to another app no longer deletes a new comment or stops editing a name.
- On iPad, tapping a label to rename it brings up the keyboard, and the rule frame's handles are easier to grab by touch.
- The sound picker's sign-in link saves the game and returns to it; closing the picker during the microphone prompt no longer starts recording.
- Adding an appearance to a deleted character no longer crashes.
- A stale saved login could keep published games from opening.
- Parents pages now open at the top.
- The Restart Game option shows on the play page outside immersive mode.

## [2026-10-14]

Codako has a brand-new homepage made just for kids, with big buttons to make a game, find your games, learn, or play what other kids have published. You can now make and save games without an account, roll dice in your rules so things happen only some of the time, and search through every published game to find the one you want.

### Added

- **Kid homepage**: "/" is now a kid menu with four big tiles: Create a Game, My Games, Learn Codako, and Play Games. Parent pages (FAQ, changelog) move under "/parents", reached through a "For parents" link.
- **Name bubble**: The header shows who's signed in, with a menu for My Games, My Profile, and Sign out. When nobody is signed in, it says games are saved on this computer only, with Sign in and Create an account buttons.
- **Games on this computer**: My Games works without signing in. It lists games saved in this browser and, once you sign in, offers to save each one to your account. Signed-out players get a Save & Exit button in the editor.
- **Dice condition**: A new dice button in the rule recording toolbar adds a "random 0-99 < 50" check, so a rule fires only some of the time. The number on the right can be edited, or you can drop a variable onto it.
- **Horse race lesson**: A new Learn Codako lesson that teaches rules with random chances.
- **Search published games**: The Published Games page has a search box that matches a game's title or its maker's username, plus a "More Games" button that pages past the top games. Each card shows who made the game and how many times it's been played.
- **Edit title & description on the play page**: Authors can fix their game's title and description where they see it, without unpublishing and publishing again.
- **Restart Game**: The play page's "..." menu can start the game over without going back to the landing screen.

### Changed

- **Kid-style pages**: Sign in, Create an account, forgot/reset password, Play Games, profiles, game tiles, and the "not found" page all use the new kid look. Create an account asks for a nickname ("don't use your real name!") and a grown-up's email.
- Edit and Play buttons now appear on top of a game's picture when you hover over it (or after a first tap on a touch screen).
- Profiles show only published games. On your own profile, a note says your other games are in My Games.
- "Explore" is now called "Published Games" and sits next to My Games.
- Once a game is published, its Save menu item says "Save & Update Published Game", so it's clear the saved copy is what players get.
- The Animate Appearances lesson now starts with a bird that just slides across the sky, then shows how to add a wings-down picture to make it flap.
- A rule's conditions start out collapsed in the rules panel.
- The stage grid is hidden while the game runs and in the player.
- Stepping back or rewinding now turns the clock hand backward.
- Signing in brings you back to the page you were on.
- Published game thumbnails keep their stage's shape instead of being cropped to a square.

### Fixed

- Playing or remixing someone's game no longer moves it around in its maker's My Games list.
- Saving a game kept on this computer, or moving it to an account, keeps the newest changes instead of an older autosave. Before, this could even save an empty game.
- An editor left open no longer puts back an old title or description after it was edited on the play page.
- Saving a game's info on its play page no longer shows "Something went wrong!", and clearing the description now actually clears it.
- On an iPad in fullscreen, the system's exit button no longer covers the menu.
- The play page no longer stops the game right away on phones that can't go fullscreen (like iPhone Safari).
- A slightly wobbly click (for example with a Magic Mouse) now picks the eyedropper, paint bucket, brush size, or color in the sprite editor.
- Published Games no longer lists a game twice or mixes in results from an old search.
- A profile for a username that doesn't exist shows "not found" instead of loading forever.
- Rule containers remember whether their "When" check was open or closed.
- Sign-in redirects only go to pages inside Codako.
- API tests now refuse to run against any database whose name doesn't end in "_test", so they can't erase a real database.

### Removed

- The Academy page and the /start page.

## [2026-06-20]

Moving the anchor square in the sprite editor no longer drags your artwork out of place. When you pick a new anchor square, Codako now nudges every rule and every actor already on a stage that uses that picture so it stays in exactly the same squares it was in before.

### Fixed

- Changing an appearance's anchor square now shifts the actors in your rules (and any actors placed on stages) so the sprite keeps occupying the same squares, instead of silently moving the artwork.

## [2026-05-29]

Level settings like width, height, wrapping, tile size, and background are now "level variables" — you can drag them into rules and change them while your game is running! There's also a brand-new background picker with pixel art packs, Unsplash photos, AI generation, and custom URLs all in one place. Doors now work through rules, so you can see and control exactly when teleporting happens.

### Added

- **Level variables**: Width, Height, Wrap Horizontally, Wrap Vertically, Tile Size, and Background are now draggable variable tiles in the right panel. You can read them in conditions and change them with rule actions — resize the stage, toggle wrapping, or swap the background mid-game! (#154)
- **Background picker modal**: A unified modal with tabs for Color, Pixel Art (CraftPix packs), Unsplash search, AI generation, and Custom URL/upload — replaces the old separate background controls. (#149)
- **Rule-driven doors**: Doors now teleport actors through an explicit teleport rule action instead of automatically. Recording a move onto a door creates both a move and a teleport action, so you can see exactly what happens and delete the teleport if you want the actor to just stand on the door. (#146)
- **Stage picker for conditions**: When a rule condition references a stage-typed variable, a dropdown of your levels now appears instead of a plain text input. (#147)
- Integration tests for rule-reference scrubbing when deleting characters, globals, or variables. (#137)

### Changed

- **Zoom controls split out**: Tile size is now a separate setting from two new checkboxes — "Zoom in to fill screen" and "Zoom out to fit screen" — so the editor and play views match. (#148)
- **AI image generation upgraded**: Sprite and background generation now use OpenAI's gpt-image-1 model (replacing the deprecated DALL-E 3), and sprite naming uses gpt-4.1-mini. (#141)
- **reCAPTCHA scoped to join page**: The Google reCAPTCHA script no longer loads on editor or play pages, improving load times. (#153)
- Background edit buttons now use a pencil icon instead of "Set…" text for visual consistency.
- Removed pagination from the per-user games list.

### Fixed

- Broken board-grid and default background images not loading due to incorrect asset URLs. (#152)
- Selection tools in the sprite editor lagging the cursor by one pixel. (#150)
- Rule editing extent appearing in the wrong vertical position after the Y-up migration. (#145)
- Paint tool not resetting to pointer after clicking an actor on the stage. (#144)
- Actor disambiguation popover sprites rendering above their white boxes after the Y-up migration. (#142)
- Multi-cell actors shifting position when dragged or checking collisions in Y-up coordinates. (#143)
- Number spinner clicks on level variables not saving the new value.
- Crash on world load when an in-memory draft hadn't been migrated to the new level-variable format.
- Crash from the hidden Stage flex placeholder when loading a new world.

## [2026-05-15]

You can now select rules and use keyboard shortcuts to copy, cut, paste, and delete them — just like you'd expect! There's also a fullscreen button in the editor toolbar so you can use the whole screen while building. We fixed a bunch of crashes, including one where deleting a global variable would break any rules that used it.

### Added

- **Rule selection with copy/paste/delete shortcuts**: Click a rule to select it, then use Delete, Cmd+C, Cmd+X, Cmd+V to manage rules. Paste creates a fresh copy with new IDs. (#126)
- **Fullscreen toggle in editor toolbar**: Re-enter or exit fullscreen from the ellipsis menu — available in both editor and player modes. (#133)

### Changed

- **Reset button redesign**: Uses a double-triangle (|<<) icon in black to clearly distinguish it from the step-by-step rewind controls. (#123)
- **Rule input styling**: Horizontal/vertical number inputs now match the freeform variable input style for a more consistent look. (#140)
- **Don't-care squares only on "before" side**: The crosshatched ignored-square overlay now correctly appears only on the left (before) side of rule previews. (#130)
- **AI sprite generation**: Sprite prompts now constrain to side/top/front views unless the user explicitly requests another perspective. (#132)
- Left side of rule recordings is readonly again during demonstration.

### Fixed

- Crash when deleting a global variable that was referenced in rules — rules are now cleaned up automatically. (#135)
- Crash when deleting a character variable that was referenced in other characters' rules — references are scrubbed on delete. (#135)
- Character z-ordering not working on the play page due to missing data. (#131)
- Anchor square position in the Turn modal was off after the Y-up migration. (#138)
- Crash when evaluated rule details were undefined for older localStorage worlds. (#134)
- Screenshot generation crashing when a character or appearance sprite was missing. (#125)
- 1-pixel offset when rotating or flipping appearance images in the sprite editor. (#124)

## [2026-05-08]

Coordinates now match the way kids think about them! Position `(1, 1)` is the bottom-left tile, and increasing Y moves you UP the stage. Existing worlds are migrated automatically the first time they load — actor positions, rule extents, move actions, and door destinations are all flipped, so games keep working without any author intervention.

### Changed

- **Bottom-left coordinate system**: World positions are now stored and displayed Y-up and 1-indexed — `(1, 1)` is the bottom-left tile, and "up" on the stage means a larger Y. What the inspector shows is exactly what's saved, so variables that copy `actor.x` or `actor.y` carry the same value the kid sees. Existing v1 worlds are migrated to v2 on load.

## [2026-04-19]

Stages are now called "Levels" throughout the editor — much easier to understand! We added a brand-new Codako Academy page with video tutorials to help you learn. The biggest new feature is **doors**: you can now create special door characters that teleport players from one spot to another, even across different levels! The play buttons got a colorful makeover (green=go, red=stop), and there's a handy new level-switcher dropdown in the toolbar so you can jump between levels without digging through settings.

### Added

- **Doors / teleportation system**: A new "Add Door" option creates a special door character that teleports any actor that steps on it to a destination you set — including destinations on other levels. You can drag the destination marker directly on the stage to place it visually. Incoming cross-level door destinations are shown with a dotted outline on the target level. (#113)
- **Codako Academy page**: A new Academy tab on the home page with curated tutorial worlds and YouTube video series for learning Codako concepts. (#114)
- **Level switcher in toolbar**: The Stage Settings button is now a split control — a dropdown that shows thumbnail previews of each level for quick switching, plus a gear icon for settings. (#117)
- **Click and Key rule shortcuts**: New "Add Click Container" and "Add Key Press Container" options in the rules panel dropdown let you create event rule containers in one step, without the multi-step flow. (#115)
- **Copy full image fallback in appearance editor**: Pressing Copy with no pixels selected now copies the whole canvas image instead of doing nothing. The menu label shows "Copy Selection" or "Copy Image" depending on whether something is selected. (#120)

### Changed

- **"Stage" renamed to "Level"** everywhere in the UI — buttons, labels, tooltips, and menus all now say "Level". The underlying data model is unchanged. (#121)
- **Simpler button labels**: "Save Changes", "Save Recording", and "Save Conditions" are now "Done". "Close without Saving" is now "Cancel". The standalone "Done" save menu item in the toolbar was removed since the game autosaves. (#122)
- **Play controls redesign**: Transport buttons are now arranged symmetrically around Stop and use stoplight colors (green=go, yellow=step, red=stop) with clearer active/inactive states. (#110)
- **Background settings revamp**: Stage background settings now have a modern pill-style Color/Image toggle, a clickable color swatch, a thumbnail preview for image URLs, and a "Dim background" toggle for image mode. (#112)
- **Recording "before" stage is always editable**: The left side of a rule recording is now always interactive, regardless of whether the "after" side has been set up yet. (#118)
- **New stages default to no background dim**: Newly created levels start with backgroundFade turned off. (#119)

### Fixed

- Evaluated rule overlay squares misaligned when the rule extent didn't start at 0,0. (#109)
- Recording extent alignment during active recording.
- Door destination variables now read through the same helper as all other variable lookups. (#116)
- TypeScript build errors in stage-actions and world-reducer. (#108)

## [2026-03-13]

You can now add new character appearances (sprites) right from within the editor, and there's a brand-new "Rewind All" button that takes your simulation straight back to the very beginning with one click. We also added a "Discard Unsaved Changes" option so you can undo all your edits since the last save, and a confirmation step before logging out so you don't lose your work by accident. Plus, a bunch of bug fixes!

### Added

- Add new appearances (sprites) directly in the editor with automatic naming (#97)
- "Rewind All" button in stage controls that jumps straight to the beginning of the simulation (#106)
- "Discard Unsaved Changes" option to revert the editor back to the last saved state (#96)
- Confirmation dialog before logging out to prevent accidental logouts (#102)
- When creating a rule condition with an actor selected on stage, the recording now opens with the full world as context — useful for seeing surrounding actors like roads and walls (#101)

### Changed

- Home page tagline updated to "video game construction set for ages 6 and up" — no age ceiling, since Codako is great for older students and teachers too (#103)
- Removed unused initial game state save/restore code — the UI for it had already been removed (#107)

### Fixed

- Deleting a game now immediately removes it from your games list (#105)
- Pressing Escape or using browser controls to exit fullscreen now correctly returns to the home/navigation view (#104)
- Rule thumbnails in the rules panel now show characters in the correct front-to-back order (#98)
- Ignored square tool now returns to the pointer tool after placing a square, and works correctly on the "before" side of a recording (#100)
- Chrome occasionally triggering unwanted side panels when dragging recording extent handles (#99)

## [2026-03-07]

The stage now fills all available space in the editor and automatically zooms to fit — no more tiny stage surrounded by empty grey! We also added a "rewind" button so you can play your game backwards, and fixed a bunch of crashes that could happen when deleting characters while recording rules. Password reset by email is now working too.

### Added

- Stage now fills all available editor space and auto-zooms to fit, just like the player view
- Rewind button in stage controls — hold it to play your game in reverse, step-by-step through history (#87)
- History is now stored as compact diffs instead of full snapshots, allowing up to 500 steps of undo (~96% smaller memory footprint) (#87)
- Create-character tool on the toolbar — click anywhere on the stage to place a brand new character (#83)
- Password reset via email — "Forgot your password?" link on the login page (#90)
- Show/hide password toggle button on login, join, and reset password pages (#92)

### Changed

- AI sprite editing moved into a modal for a cleaner look
- Library "+" button now directly creates a new character; "More" menu contains Explore Characters and Set Character Order (#78)
- "Add" buttons in the Rules/Variables sidebar now use "+" icons for consistency (#86)
- TickClock moved to the right of the Forward button in stage controls (#82)
- Key Pressed conditions now default to "=" comparator instead of "contains" (#80)

### Fixed

- Crash when deleting a character while a recording was in progress for that character (#0460a97, #3c03fff)
- Selected actors for a deleted character remaining selected when viewing a different character (#e87c5b6)
- Stage crashes (undefined actor) after undo/redo or character deletion (#26b6db1)
- Drag-selection box appearing beneath actors on stage — now renders on top (#81)
- Transformed multi-cell actors becoming unclickable (#88)
- Actor transform: conditions like "rotation = 0" now match actors with no rotation set (#94)
- Saving failing silently when localStorage is full — now shows a console warning (#4aad333)
- Duplicate "Back to login" link on the password reset success page (#95)
- Password reset emails not sending due to missing AWS region (#91)
- Password reset email button showing white text on white background in some email clients (#93)

## [2026-02-13]

Games are now much better on iPads and phones! You'll see on-screen arrow keys and buttons so you can play games that use keyboard controls even without a real keyboard. There's also a prompt to go fullscreen so you have more room to build. We added AI-powered image editing for sprites, fixed some tricky bugs, and tidied up the stage settings.

### Added

- On-screen touch keyboard for mobile and tablet devices — games with key press rules now show tap-friendly buttons so you can play on iPad (#75)
- Fullscreen mode prompt on touch devices to maximize workspace in the editor and player (#72)
- AI-powered sprite image editing via `gpt-image-1` in the appearance editor (#70)
- Prominent "Add Stage" placeholder card in the stage list, making it easier to discover how to add new stages (#71)

### Changed

- Stage toolbar button renamed to "Stage Settings" for clarity (#71)
- reCAPTCHA badge hidden on editor and play pages to avoid overlapping controls (#77)

### Fixed

- Actor disambiguation dropdown showing wrong options when clicking non-anchor squares of multi-square actors (#76)
- Player view sometimes loading stale data when a draft save was still in progress (#74)
- Game clock not advancing when no rules fire during a tick (#73)
- Build errors (#d2e3a78)

## [2026-02-06]

You can now control which characters appear in front of or behind other characters! Use the new "Set Character Order" option in the Library panel to drag and drop characters into the order you want. When characters overlap on the stage, clicking once selects the one on top, and clicking again lets you pick from all the characters stacked there.

### Added

- Character z-order system for controlling which characters draw in front of others on the stage
- "Set Character Order" modal in the Library panel's + menu for drag-and-drop layer reordering
- Smarter actor selection: clicking overlapping actors selects the topmost one first, with a second click showing a popover to pick from all overlapping actors

### Changed

- Character order modal displays top-of-list as drawn on top (most intuitive ordering)
- Library panel now lists characters in z-order
- Screenshots and stage rendering respect character z-order

### Fixed

- Select-all not working immediately after opening the paint modal

## [2026-01-24]

We made it easier to work on your games with a new "Save & Exit" feature that lets you save drafts and exit without losing work. You can now turn rules on and off by clicking the colored circle next to each rule - great for testing how your game works! There's also a cool new spinning clock that shows when your game is running. We fixed some annoying bugs too, like characters disappearing when you edit them and the game freezing when you delete variables.

### Added

- Save & Exit with draft support - save your work and exit, or exit without saving. Your draft is preserved if you reload the page (#52)
- Enable/disable rules by clicking the traffic light circle - disabled rules are skipped during simulation and show a diagonal slash on hover (#54)
- TickClock visual indicator that spins during playback, steps on Forward click, and shows tick count on hover (#55)
- Drag-and-drop actors directly into actor-type variable boxes (#47)

### Changed

- Custom sprite dragging system that shows all selected sprites during multi-drag, displays transforms correctly on all browsers, and works outside stage boundaries (#62)
- Keyboard input now works when game is paused - hold a key and click Forward to test key-triggered rules (#60)
- Pixel canvas uses pointer capture for smoother drawing, fixing offset issues in scroll containers (#57)
- Rules list drop zone extends to fill the panel, making it easier to drop rules at the end (#56)
- Variable panel shows placeholder ("—") when multiple actors with different values are selected (#59)
- Converted store provider and undo-redo utilities to TypeScript (#51)

### Fixed

- System freeze when deleting variables used in rules - now shows a warning dialog listing affected rules with option to delete anyway (#50)
- Disappearing character bug when anchor square was outside trimmed image bounds - anchor now auto-adjusts when saving (#49)
- Actor selection popover layout for rotated/flipped actors with non-zero anchor points (#58)
- Selected pixels disappearing when using canvas expand/shrink - selection is now flattened first (#53)
- Worlds list not refreshing after deleting a game (#48)

## [2025-01-01]

We added email notifications! Now when someone remixes your game, you'll get an email letting you know. You can also opt in to weekly summaries showing how many people played your games. We also made it so game creators can choose when to share their games on the Explore page, and added a "camera follow" feature that keeps your character in view when moving around large stages.

### Added

- Email notification system with AWS SES and Handlebars templates
- Fork notifications: game owners receive an email when someone remixes their game
- Weekly play summary emails showing engagement metrics
- Periodic task scheduler for scheduled email delivery
- User notification settings (stored as JSONB) to control email preferences
- Published flag for games: only published games appear on Explore page
- Camera follow feature: stages can track and center on a specific actor during playback
- Actor X/Y position exposed as magic variables for use in rule conditions and actions
- CAPTCHA verification on user registration
- Tutorial audio updated with child-friendly voice (ElevenLabs)

### Changed

- Replaced SendGrid with AWS SES for email delivery
- Improved cold start reliability by awaiting TypeORM initialization (#46)

### Fixed

- Staging environment API calls incorrectly routing to production backend

## [2025-12-30]

We converted lots of code to TypeScript to make it easier to catch bugs, and fixed some visual glitches in the appearance editor. You'll also notice the rule inspector now shows you exactly which conditions are passing or failing when you test your rules.

### Added

- Changelog page that renders this file directly from GitHub (#43)
- Changelog generator command for keeping this file up to date (#44)

### Changed

- Converted appearance editor, toolbar, and many page components to TypeScript (#29, #30, #31, #32, #33)
- Refactored buildNamingPayload to top-level function with helpers (#37)
- Added typed useAppSelector and useEditorSelector hooks (#36)

### Fixed

- Hide condition status circles when rule has not been evaluated (#35)
- Appearance editor canvas pixel alignment bugs (#34)
- Build and backend test issues

## [2025-12-26]

We added a testing framework so we can catch bugs before you see them! We also fixed a bunch of small issues - like the color palette being hard to click, and rotated characters looking weird when you drag them.

### Added

- Mocha unit test framework and initial test suite (#11)
- Backend test infrastructure with mocha, chai, and supertest (#24)
- Tests for users and characters API routes (#25)
- World-operator integration tests for game simulation (#26)
- World-operator and world-lifecycle Claude Code skills (#19, #21)
- CLAUDE.md for Claude Code guidance (#10)

### Changed

- Support non-square canvas sizes for AI sprite generation (#14)
- Upgraded TypeORM to 0.3.28 (#23)

### Fixed

- Color palette always clickable now (#13)
- Garbled drag image for rotated/flipped actors (#16)
- Rule and appearance tools reset properly on background click (#17)
- Delete tool now respects multi-selection (#12)
- Various edge cases and potential bugs (#15)

## [2025-12-12]

You can now control how animations play - choose between smooth movement, step-by-step, or instant!

### Added

- Animation control for actions: linear, single step, or skip modes

## [2025-11-25]

We improved how characters turn and face different directions. You can also now see and control individual animation frames for your characters.

### Added

- Visualize and disable individual animation frames
- Less than (<) and greater than (>) comparators for number conditions

### Changed

- Direction is now a "turn" action that's easier to understand and use

## [2025-10-04]

We made playback mode smarter - it now pauses when you switch tools and prevents accidental changes to your game while it's running.

### Changed

- Playback pauses automatically when switching out of pointer mode
- Stage prevents dragging actors during playback
- Clicking a character in recording mode now selects its variables automatically
- Multiple edits to the same variable create a single rule action

### Fixed

- Zoomed out stages now handle drag boxes, outlines, and cursors correctly
- Appearance comparisons work correctly with string comparators

## [2025-09-25]

Big update! You can now select multiple actors at once by drawing a box around them, and drag them all together. We also added AI-powered automatic naming for your rules, so you don't have to think of names yourself.

### Added

- Multi-actor selection with drag box on stage
- Multi-actor drag, move, and delete support
- AI auto-naming for rules (#9)
- Custom mouse cursors that center properly on click points
- New "direction" system with all transform options

### Changed

- Rule icons updated from camera to before/after style

### Fixed

- Deleting a character that is referenced in rules
- Half-pixel positioning in pixel canvas
- Various Sentry-reported errors

## [2025-09-07]

Bug fix week! We squashed several issues with rule conditions and character appearances.

### Fixed

- Rule conditions expecting the wrong actor
- Editing the second appearance of a character
- Various Sentry-reported issues

## [2025-08-22]

You can now see your character's variables right on the sprite while you play! We also added a staging environment so we can test big changes before releasing them to everyone.

### Added

- Sprite variable overlay - see variable values on actors during play (#8)
- Read and write appearance names within the appearance editor
- Staging environment for testing larger changes
- Arbitrary conditions on rule containers using globals for key presses and clicks

### Changed

- IDs now include data type prefixes for easier debugging
- Character and appearance both get named in the paint modal

## [2025-07-18]

Small fixes this week for the "ignore square" tool and some behind-the-scenes error tracking.

### Fixed

- "Ignore square" tool clears properly when canceling recording mode
- Ignored squares render correctly in production

## [2025-07-08]

Lots of new tools this week! You can now use a stamp tool to quickly copy characters and rules, and a trash tool to delete conditions and actions. We also made labels easier to edit with a single click.

### Added

- Stamp tool for copying characters, appearances, and rules
- Option-drag to duplicate rules within a character
- Trash tool for deleting actions and conditions from rules
- Default appearance condition added to new rules automatically
- Sentry error tracking for catching bugs
- GitHub Action for automatic deployment to Fly.io

### Changed

- Labels now edit with single-click instead of double-click
- Muted background option and sprite renaming (#7)

### Fixed

- Cut/copy/paste now works in text fields
- Moving actors created within a rule
- Stamp tool cancels properly on first click
- Empty labels maintain their height
- History navigation ("back" button) skips frames with no changes
- Various crashes and Sentry-reported errors

## [2025-06-20]

Variables got a big upgrade! You can now use text (not just numbers) for variable values, and compare them in more ways. We also added background removal for sprites so you can paste images from anywhere.

### Added

- String variable values - variables can now hold text, not just numbers
- Expanded comparators for variable conditions
- Background removal for sprites (#6)
- Scaled rendering for larger stages

### Changed

- Left and right sides of rule actions are now identical and replaceable
- Removed instructional screen when starting a recording (faster workflow)
- Data migrations for backwards compatibility with old saves

### Fixed

- Old saves not loading due to `flip-xy` transform issue
- Graceful handling when rule scenarios match but no empty squares available

## [2025-05-18]

You can now create bigger characters that take up more than one square! We also made it easier to select actors with a single click, and the drawing canvas now trims empty space automatically.

### Added

- Support for larger sprites that span multiple tiles (#5)
- Single click to select actors on stage
- Large sprite support in stage screenshots

### Changed

- Canvas automatically trims empty rows/columns when saving
- Expanded color picker with "clear" color option and pen sizes

### Fixed

- Scroll bar now allows full canvas scrolling when zoomed
- Stamping no longer creates overlapping actors for multi-tile sprites
- Drag and drop sprite orientation

## [2025-04-06]

Animations are smoother now! When your game runs, you'll see characters move from square to square instead of just jumping.

### Added

- Animated tick frames - characters smoothly move between positions

## [2025-03-08]

We made Codako work better on iPads, and improved the stamp tool so you can see which character you're about to place.

### Added

- iPad support with mobile-specific styling and viewport settings
- Stamp tool cursor shows the character you picked up

### Changed

- Direct editing of rule actions (removed "prefs" menu)
- Converted recording components to TypeScript

### Fixed

- Relative position issues in rules
- Stamp and trash tools now return to pointer mode after use

## [2024-12-01]

### Added

- Initial public release of Codako
- Programming by demonstration interface for creating games
- 2D grid-based stage system
- Character and actor system with sprites
- Rule-based simulation engine
- Explore page for discovering public games
- User profiles and authentication
- Fork/remix functionality for games

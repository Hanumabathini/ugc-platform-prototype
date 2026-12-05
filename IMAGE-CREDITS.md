# Image credits

Every image in this site and where it comes from. No stock photos are used, so there is no third-party licence or attribution to carry.
No image shows a real person, a real brand or a real logo. Nothing implies that any person or company uses Creator Hub.

## Photographs (`img/photo/*.svg`, WebP inside)

All photographs were **generated for Creator Hub** on 4 Dec 2026 by the project's image generator (Grok Bot image generation) from written prompts.
- They are original images, not copies of any stock or third-party photo.
- Every prompt ruled out people, faces, hands, legible text, logos and brand names. The tech and gaming prompts also asked for generic, unbranded designs.
- They are used as category and section imagery under the project's own rights.

Each image is exported as WebP at quality 72, in two widths.

**File format.** The repository is updated through GitHub's contents API, which only takes text. So each WebP is stored base64-encoded inside a one-element SVG wrapper (`<image href="data:image/webp;base64,…">`) that keeps its exact pixel size.
- The browser decodes the same WebP bytes, at about a third more transfer.
- `width`, `height`, `srcset` and lazy loading work as usual.
- The raw `.webp` files can replace the wrappers one for one (same names, `.webp` extension) once binary pushes are available.

| File(s) | Subject | Used on |
| --- | --- | --- |
| `hero-studio-1024/640.svg` | Phone on a tripod filming a skincare bottle on linen | Landing (`auth.html`), About hero, Plans (creator), `#/join` intro, default cover |
| `section-handshake-800/480.svg` | Two signed copies of the same agreement with a pen | About: The Digital Handshake |
| `section-pay-800/480.svg` | Planner, calculator and receipt on a desk | About: How pay works |
| `section-dealroom-800/480.svg` | Laptop, storyboard prints and a camera | About: Deal Room; Plans (business) |
| `cat-beauty-640/320.svg` | Serum bottle, cream jar and jade roller | Skincare and beauty briefs |
| `cat-home-640/320.svg` | Ceramic vase, linen throw and candle | Home and lifestyle |
| `cat-tech-640/320.svg` | Generic speaker, earbud case, cable and action camera | Tech and gadgets |
| `cat-food-640/320.svg` | Granola bowl and iced coffee | Food and drink |
| `cat-fitness-640/320.svg` | Yoga mat, dumbbells, bottle and towels | Fitness and wellness |
| `cat-fashion-640/320.svg` | Knit sweater, silk scarf, loafers and earrings | Fashion and style |
| `cat-finance-640/320.svg` | Piggy bank, plain coins and notebook | Personal finance |
| `cat-travel-640/320.svg` | Carry-on, paper map, hat and film camera | Travel |
| `cat-parenting-640/320.svg` | Wooden stacking toy, knitted bunny and blankets | Parenting and family |
| `cat-gaming-640/320.svg` | Generic controller, headphones and lamp | Gaming |

Where the category images appear:
- covers and thumbnails on brief cards (Find Deals);
- the sample creator directory;
- placeholder portfolio tiles on **fictional sample** profiles in the signed-out demo only. On real accounts, a portfolio piece with no upload shows a neutral illustration, never a photo that could pass for the creator's own work;
- Deal Room pipeline cards, when the deal title names a category.
- the Category exclusivity section of a connected deal, for its signed product category.

## Illustrations and icons (`img/illus/*.svg`, `img/icon/*.svg`)

These were drawn for Creator Hub as hand-written SVG and are owned by the project.
- They use only the approved palette: Deep Ocean `#123B40`, Aqua Splash `#85CED1`, Cloud White `#F5F8F7`, Graphite `#20282C` and Muted Teal `#397D80`.
- **Illustrations:**
  - empty states (`empty`, `empty-inbox`, `empty-deals`);
  - the four-step hiring loop (`step-brief`, `step-apply`, `step-handshake`, `step-paid`);
  - onboarding (`onboard-profile`, `onboard-work`, `onboard-rates`, `onboard-publish`);
  - the desk header (`desk`);
  - usage-rights renewals on the deal page (`usage-renewal`);
  - Your data in Settings (`account-data`);
  - Workspaces in Settings (`workspaces`);
  - the avatar texture (`avatar-pattern`).
- **Icons:** navigation and UI icons, applied as CSS masks in the current text colour (`alert` marks exclusivity warnings and deletion blockers; `download` and `trash` are for Your data in Settings; `switch` is for switching workspaces). `gift` labels product-only and unpaid briefs, `globe` is the company-website prompt, and `flag` marks briefs flagged by moderators. `clock` marks a creator's on-time delivery record (with `payments` for a brand's payment record), and `star` marks two-sided deal reviews. `check` heads the staff Free applying check.

## Avatars

People without an uploaded photo get a monogram avatar: their initials on a palette colour with a soft pattern.
- This comes from `js/images.js` or CSS, so no photo of a person is used.
- A real uploaded photo replaces it where one exists.

## Rules for adding images

- Use only images generated for the project, drawn in SVG, or stock under a licence that allows commercial use without attribution (Unsplash or Pexels licence).
- Add every new image to this file with its source URL and licence.
- No real brand logos. No identifiable real people presented as users or customers.
- Export as WebP (stored in an SVG wrapper for now, as described above). Set `width` and `height`. Use `loading="lazy"` below the fold.
- Write meaningful `alt` text. Use `alt=""` when the image is decorative.

# AKBER IMPEX — Recruitment homepage demo

A responsive, Russian-language frontend for a placement and recruitment consultancy. Static HTML, CSS and JavaScript with no dependencies, backend, APIs or database.

## Features

- Candidate-focused hero and separate paths for job seekers and employers.
- Six explicitly labelled illustrative vacancy cards.
- Local role, city and category filtering with result counts, empty state and reset.
- Job detail dialogs that prefill the candidate enquiry form with a role and city.
- Candidate services, employer recruitment services, process and FAQ sections.
- Candidate/employer enquiry toggle with appropriate fields and native validation.
- Company introduction in a modal.
- Responsive mobile navigation, accessible native dialogs and reduced-motion support.
- Self-hosted Cyrillic Manrope fonts.

## Demo boundaries

All job cards are examples, not active vacancies. No real employer names, salaries, success statistics or testimonials are invented. Descriptions of recruitment services are proposed website copy and require client review.

Forms validate only inside the current page. The validation button stays disabled until the local submit handler is installed. No network requests, submissions, trackers, document uploads or persistent storage are used. All visible success messages explicitly state that the enquiry was not sent and data were not saved. City labels describe example vacancies or enquiry geography, not a branch-office network.

This is frontend only. There is no admin panel, account system or applicant database. Search indexing is intentionally disabled for the demo.

## Structure

- dist/index.html — semantic Russian homepage.
- dist/styles.css — responsive pine-green visual design.
- dist/app.js — filters, dialogs, enquiry modes and local validation.
- dist/assets/ — photograph, favicon and self-hosted fonts.

## Hosting

Deploy as a static site. Publish directory: dist. No application build step is required.

## Assets

Recruitment photograph: Vitaly Gariev / Unsplash.
Source: https://unsplash.com/photos/two-women-shaking-hands-across-a-desk-9TF9pMrCFMo
License: https://unsplash.com/license
The photo illustrates recruitment and is not presented as a photo of company employees.

Manrope: The Manrope Project Authors; SIL Open Font License 1.1.
The existing font license is retained with the assets.

The geometric AKBER IMPEX mark is a proposed visual identity for the demonstration.

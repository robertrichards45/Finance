"""Build résumé example pages by job: python3 scripts/build-job-examples.py

Every sample bullet is for a fictional applicant and is labeled as such. Pages never promise an interview.
The slug list is also read by lib/job-pages.js so the server routes and indexes exactly these pages.
"""
from pathlib import Path
from html import escape as e
import json

ROOT = Path(__file__).resolve().parent.parent
REVIEWED = 'December 18, 2026'

JOBS = [
{'slug': 'security-officer-resume', 'job': 'Security Officer', 'target': 'private',
 'title': 'Security officer résumé example and writing tips',
 'description': 'A security officer résumé example with a summary, duty bullets and skills, plus tips for veterans coming from military police and security forces.',
 'intro': 'Security employers look for reliability, clear reports and calm judgment. Your résumé should show the posts you covered, the procedures you followed and the records you kept, in plain words a site manager understands.',
 'looks_for': ['A current state guard card or license, if your state requires one, listed near the top.',
               'The types of sites you covered: offices, warehouses, hospitals, events, residential buildings.',
               'Patrols, access control, alarm response and incident reports, described as the tasks you actually did.',
               'Equipment and systems you used: CCTV, access-control software, radios, visitor logs.',
               'Schedule flexibility: nights, weekends and holidays, if true.'],
 'summary': 'Security officer with experience in access control, patrols and incident reporting at a 24-hour distribution center. Comfortable with CCTV monitoring, visitor management and radio communication. Available nights and weekends.',
 'bullets': ['Controlled access at the main gate, checking IDs and visitor appointments for roughly 150 drivers and visitors per shift.',
             'Completed hourly interior and exterior patrols and recorded findings in the site log.',
             'Wrote clear incident reports for property damage and trespass, including times, locations and actions taken.',
             'Monitored 24 CCTV cameras and dispatched patrol officers by radio when alarms activated.'],
 'skills': ['Access control', 'Patrol procedures', 'Incident reports', 'CCTV monitoring', 'De-escalation', 'Radio communication', 'Visitor management'],
 'veterans': 'Military police (Army 31B), Navy Master-at-Arms (MA), Air Force Security Forces (3P0X1) and Marine Corps military police (5811) map directly to this work. Describe gate and patrol duties, entry-control procedures and reports in civilian words, and list any state guard license you actually hold. Military training does not automatically count as a civilian guard license.'},
{'slug': 'police-officer-resume', 'job': 'Police Officer', 'target': 'private',
 'title': 'Police officer résumé example for local and state departments',
 'description': 'A police officer résumé example with a summary, patrol and report-writing bullets and skills, plus tips for military police and lateral applicants.',
 'intro': 'Police departments read résumés for judgment, report writing and community contact. Be specific about the calls, investigations and training you were part of, and accurate about your certifications and authority.',
 'looks_for': ['Your peace officer certification status, written exactly as it stands (certified, eligible, academy graduate or none yet).',
               'Patrol, calls for service, traffic enforcement and arrests you were actually involved in.',
               'Report writing and court testimony experience.',
               'Training such as field training, de-escalation, first aid or firearms qualification, with dates when relevant.',
               'Community work and any second language you speak.'],
 'summary': 'Patrol officer with four years of experience responding to calls for service, conducting traffic stops and writing detailed incident reports. Completed field training and de-escalation courses. Conversational Spanish.',
 'bullets': ['Responded to an average of 12 calls for service per shift, including disturbances, thefts and traffic collisions.',
             'Wrote incident and arrest reports that supported prosecution; testified in municipal court when subpoenaed.',
             'Served as a field training officer for two newly hired officers after completing the department\'s FTO course.',
             'Took part in monthly neighborhood meetings with residents and business owners.'],
 'skills': ['Patrol', 'Report writing', 'Traffic enforcement', 'De-escalation', 'Evidence handling', 'Court testimony', 'Community policing'],
 'veterans': 'Military police experience is valued by many departments, but it does not transfer as a civilian peace officer certification. State the training you completed and the duties you performed, and check each department\'s veteran preference and lateral-entry rules. Applying to federal law enforcement? See the federal police résumé guide.'},
{'slug': 'warehouse-worker-resume', 'job': 'Warehouse Worker', 'target': 'private',
 'title': 'Warehouse worker résumé example and skills list',
 'description': 'A warehouse worker résumé example with picking, packing and forklift bullets, a skills list, and tips for veterans with supply and logistics experience.',
 'intro': 'Warehouse hiring managers want to know you are safe, accurate and reliable on your feet. Show the equipment you are certified on, the systems you used and the volume you handled.',
 'looks_for': ['Equipment certifications: forklift, reach truck, pallet jack, order picker, with the certification date.',
               'Picking, packing, receiving, shipping, cycle counts and loading, as you actually did them.',
               'Scanners and warehouse systems (WMS) you used.',
               'Safety: lifting, lockout/tagout awareness, a clean safety record if true.',
               'Shift availability and overtime.'],
 'summary': 'Warehouse associate with two years of experience in receiving, picking and shipping at a regional distribution center. Certified forklift and reach truck operator. Accurate with RF scanners and cycle counts.',
 'bullets': ['Picked and packed customer orders with an RF scanner, averaging about 110 lines per hour.',
             'Unloaded inbound trailers, checked shipments against packing lists and reported damage and shortages.',
             'Operated forklifts and reach trucks to put away pallets up to the fifth rack level.',
             'Completed weekly cycle counts for an assigned zone and corrected location errors in the WMS.'],
 'skills': ['Forklift (certified)', 'RF scanners', 'Order picking', 'Receiving', 'Shipping', 'Cycle counts', 'WMS'],
 'veterans': 'Supply and logistics roles such as Army 92A and 92Y or Navy Logistics Specialist (LS) cover receiving, storage, inventory and issue. Use civilian words like "inventory", "receiving" and "shipping", and list licenses you hold now. A military forklift license may need to be renewed under the new employer\'s program.'},
{'slug': 'logistics-coordinator-resume', 'job': 'Logistics Coordinator', 'target': 'private',
 'title': 'Logistics coordinator résumé example for career changers and veterans',
 'description': 'A logistics coordinator résumé example with shipment, inventory and vendor bullets, a skills list, and tips for translating military logistics experience.',
 'intro': 'Logistics coordinators keep shipments, inventory and paperwork moving. Employers want to see the volume you coordinated, the systems and carriers you worked with, and how you solved delays.',
 'looks_for': ['Shipment scheduling, carrier coordination and tracking.',
               'Inventory control, purchase orders and vendor communication.',
               'Systems: ERP or warehouse software, Excel, transportation management systems.',
               'Documentation: bills of lading, customs or hazardous materials paperwork, if you handled it.',
               'Problem solving: late shipments, shortages and how you fixed them.'],
 'summary': 'Logistics coordinator with experience scheduling inbound and outbound shipments, managing inventory records and working with carriers and vendors. Strong in Excel and ERP data entry. Former Army supply specialist.',
 'bullets': ['Scheduled about 40 outbound truckloads a week with three regional carriers and tracked delivery status.',
             'Kept inventory records for 1,200 line items accurate, reconciling discrepancies after each monthly count.',
             'Prepared bills of lading and shipping documents and filed proof of delivery.',
             'Worked with vendors to reschedule late deliveries and updated the production team on new arrival dates.'],
 'skills': ['Shipment scheduling', 'Carrier coordination', 'Inventory control', 'Excel', 'ERP data entry', 'Bills of lading', 'Vendor communication'],
 'veterans': 'Army 92A, 92Y and 88N, Navy Logistics Specialist (LS), Marine Corps 3043 Supply Administration and Air Force Material Management (2S0X1) all involve this work. Replace military system names with what they did ("inventory and requisition system"), keep the volumes you can support, and avoid acronyms a civilian recruiter won\'t know.'},
{'slug': 'it-help-desk-resume', 'job': 'IT Help Desk Technician', 'target': 'private',
 'title': 'IT help desk résumé example and skills list',
 'description': 'An IT help desk technician résumé example with ticket, account and hardware bullets, a skills list, and tips for veterans with IT specialist experience.',
 'intro': 'Help desk managers want people who fix problems, document their work and stay patient with users. Show the systems you supported, the kinds of tickets you closed and any certifications you hold.',
 'looks_for': ['Certifications you have earned, such as CompTIA A+ or Network+, with the year.',
               'Ticket volume and the kinds of issues you resolved: passwords, printers, email, software installs, hardware.',
               'Systems: Windows, Active Directory, Microsoft 365, ticketing tools.',
               'Customer service: phone, chat or walk-up support.',
               'Documentation: knowledge-base articles or procedures you wrote.'],
 'summary': 'Help desk technician with experience supporting 300 users by phone, chat and in person. Resolves account, email, printer and hardware issues in Windows and Microsoft 365 environments. CompTIA A+ certified.',
 'bullets': ['Resolved about 25 tickets a day covering password resets, email, printers and software installs.',
             'Created and disabled user accounts and managed group membership in Active Directory.',
             'Imaged, set up and delivered new laptops for incoming employees.',
             'Wrote eight knowledge-base articles for common issues so users could fix them without a ticket.'],
 'skills': ['Windows 10/11', 'Active Directory', 'Microsoft 365', 'Ticketing systems', 'Hardware setup', 'Troubleshooting', 'Customer service'],
 'veterans': 'Army 25B IT Specialist, Navy Information Systems Technician (IT) and Marine Corps Data Systems Administrator (0671) experience fits help desk and desktop support roles. List civilian certifications you actually hold. Mention a security clearance only if it is current and appropriate for the job.'},
{'slug': 'office-administrative-assistant-resume', 'job': 'Administrative Assistant', 'target': 'private',
 'title': 'Administrative assistant résumé example and skills list',
 'description': 'An administrative assistant résumé example with scheduling, records and office-support bullets, a skills list, and tips for veterans with admin and HR experience.',
 'intro': 'Administrative assistants keep an office organized. Employers look for scheduling, communication, accuracy with records and comfort with office software, shown with real examples rather than adjectives.',
 'looks_for': ['Calendar and travel coordination for the people you supported.',
               'Records, filing and data entry, with the systems you used.',
               'Software: Microsoft Word, Excel, Outlook, Teams or Google Workspace.',
               'Front-desk work: phones, visitors, mail and deliveries.',
               'Discretion with confidential information.'],
 'summary': 'Administrative assistant with experience managing calendars, preparing documents and keeping records for a six-person team. Skilled in Microsoft Word, Excel and Outlook. Handles confidential personnel files carefully.',
 'bullets': ['Managed calendars and booked travel for three managers, resolving scheduling conflicts before they reached them.',
             'Prepared letters, meeting agendas and minutes in Word and distributed them the same day.',
             'Kept a personnel and training records spreadsheet current for 60 employees.',
             'Answered the main phone line, greeted visitors and handled incoming mail and deliveries.'],
 'skills': ['Calendar management', 'Microsoft Word', 'Excel', 'Outlook', 'Records management', 'Data entry', 'Customer service'],
 'veterans': 'Army 42A Human Resources Specialist, Navy Yeoman (YN), Marine Corps Administrative Specialist (0111) and Air Force personnel (3F0X1) roles cover exactly this work. Translate personnel actions, correspondence and records into civilian terms, and keep any personal data you handled out of the résumé.'},
]

TARGET_HREF = {'private': '/start?type=private', 'federal': '/start?type=federal'}


def shell(slug, title, description, body, ld):
    canonical = 'https://resumebuilder.shop/' + slug
    return (f'<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
            f'<title>{e(title)} | CareerLaunch AI</title><meta name="description" content="{e(description)}"><link rel="canonical" href="{canonical}">'
            f'<meta property="og:type" content="article"><meta property="og:title" content="{e(title)}"><meta property="og:description" content="{e(description)}">'
            f'<meta property="og:url" content="{canonical}"><meta property="og:image" content="https://resumebuilder.shop/media/careerlaunch-share.png">'
            f'<link rel="icon" href="/mark.svg" type="image/svg+xml"><link rel="stylesheet" href="/styles.css"><link rel="stylesheet" href="/growth.css">'
            f'<script type="application/ld+json">{ld}</script><script src="/growth.js" defer></script></head><body><a class="skip" href="#main">Skip to content</a>'
            f'<header class="site-header"><a class="logo" href="/">CareerLaunch<span>AI</span></a></header><main id="main" class="shell growth-main">{body}</main>'
            f'<footer><div class="footer-links"><a href="/about">About</a><a href="/guides">Résumé guides</a><a href="/resume-examples">Résumé examples by job</a><a href="/job-match-checker">Free job match checker</a>'
            f'<a href="/cover-letter-check">Free cover letter check</a><a href="/policies">Policies</a><a href="/privacy.html">Privacy</a><a href="/terms.html">Terms</a></div>'
            f'<p class="fine">CareerLaunch AI is independent and not affiliated with any employer or government agency. Examples use fictional applicants.</p></footer></body></html>')


def article_ld(j):
    url = 'https://resumebuilder.shop/' + j['slug']
    graph = [{'@type': 'Article', 'headline': j['title'], 'description': j['description'], 'url': url, 'mainEntityOfPage': url,
              'author': {'@type': 'Organization', 'name': 'CareerLaunch AI', 'url': 'https://resumebuilder.shop/'},
              'publisher': {'@type': 'Organization', 'name': 'CareerLaunch AI', 'url': 'https://resumebuilder.shop/'}, 'inLanguage': 'en-US'},
             {'@type': 'BreadcrumbList', 'itemListElement': [
                 {'@type': 'ListItem', 'position': 1, 'name': 'Résumé examples', 'item': 'https://resumebuilder.shop/resume-examples'},
                 {'@type': 'ListItem', 'position': 2, 'name': j['job'] + ' résumé', 'item': url}]}]
    return json.dumps({'@context': 'https://schema.org', '@graph': graph}, ensure_ascii=False).replace('<', '\\u003c')


def cta(j):
    return (f'<aside class="growth-cta"><h2>Write your {e(j["job"].lower())} résumé from your own experience.</h2>'
            '<p>Your first résumé is free: write it yourself and download the PDF. 7-Day Access is $4.99 once (Word file, cover letter and 3 AI requests) and never renews. Veterans get 20% off.</p>'
            f'<div class="actions"><a class="button" data-growth-event="builder_cta" href="{TARGET_HREF[j["target"]]}">Start my résumé free</a>'
            '<a class="text-link" href="/job-match-checker">Check it against a job posting →</a></div>'
            '<p class="fine">Review every line before you apply. No résumé, tool or example guarantees an interview.</p></aside>')


for j in JOBS:
    others = ''.join(f'<a class="growth-card" href="/{o["slug"]}">{e(o["job"])} résumé example</a>' for o in JOBS if o is not j)
    body = (f'<nav class="growth-crumb" aria-label="Breadcrumb"><a href="/resume-examples">Résumé examples</a> / {e(j["job"])}</nav>'
            f'<p class="eyebrow">RÉSUMÉ EXAMPLE</p><h1>{e(j["title"])}</h1><p class="lead">{e(j["intro"])}</p>'
            f'<p class="fine">CareerLaunch AI editorial team · Reviewed {REVIEWED} · Example uses a fictional applicant</p><div class="growth-article">'
            '<section><h2>1. What hiring managers look for</h2><ul>' + ''.join(f'<li>{e(x)}</li>' for x in j['looks_for']) + '</ul></section>'
            f'<section class="growth-example"><p class="eyebrow">FICTIONAL EXAMPLE</p><h2>2. Sample summary</h2><blockquote>{e(j["summary"])}</blockquote>'
            '<h2>3. Sample experience bullets</h2><ul>' + ''.join(f'<li>{e(b)}</li>' for b in j['bullets']) + '</ul>'
            '<p class="fine">These lines describe an invented applicant. Use them to see the structure (action, task, scope), then replace every detail, number and tool with your own. Leave out any number you can\'t support.</p></section>'
            '<section><h2>4. Skills to list (only the ones you have)</h2><p>' + ' · '.join(e(s) for s in j['skills']) + '</p>'
            '<p>Put the skills a posting asks for first, using the posting\'s own words where they honestly describe your experience. The free <a class="text-link" href="/job-match-checker">job match checker</a> shows which terms from a posting your résumé is missing.</p></section>'
            f'<section><h2>5. Coming from the military?</h2><p>{e(j["veterans"])}</p><p><a class="text-link" href="/military-to-civilian-resume">Read the military-to-civilian résumé guide →</a>'
            + (' <a class="text-link" href="/federal-police-resume">Federal police résumé guide →</a>' if j['slug'] == 'police-officer-resume' else '') + '</p></section>'
            '<section><h2>6. Final checks before you apply</h2><ul><li>One or two pages, with your most relevant job first.</li><li>Dates as month and year, and no unexplained gaps (see <a class="text-link" href="/resume-employment-gaps">how to explain a gap</a>).</li>'
            '<li>Every certification and license current and accurately named.</li><li>Phone number and email checked twice.</li><li>Saved as a PDF unless the employer asks for Word.</li></ul></section></div>'
            + cta(j) + f'<section><h2>More résumé examples</h2><div class="growth-grid">{others}</div></section>')
    (ROOT / (j['slug'] + '.html')).write_text(shell(j['slug'], j['title'], j['description'], body, article_ld(j)))

hub = ('<p class="eyebrow">RÉSUMÉ EXAMPLES BY JOB</p><h1>Résumé examples you can learn from.</h1>'
       '<p class="lead">Each example shows what employers in that field look for, a sample summary, sample bullets, skills and tips for veterans. Every example uses a fictional applicant; your résumé should use your own facts.</p><div class="growth-grid">'
       + ''.join(f'<article class="growth-card"><p class="eyebrow">{e(j["job"].upper())}</p><h2><a href="/{j["slug"]}">{e(j["title"])}</a></h2><p>{e(j["description"])}</p><a class="text-link" href="/{j["slug"]}">See the example →</a></article>' for j in JOBS)
       + '</div><section class="growth-cta"><h2>Need a federal résumé instead?</h2><p>USAJOBS résumés follow different rules: hours per week, month/year dates and a two-page limit.</p><a class="button" href="/federal-resume-guide">Read the federal résumé guide</a></section>')
hub_ld = json.dumps({'@context': 'https://schema.org', '@type': 'CollectionPage', 'name': 'Résumé examples by job', 'url': 'https://resumebuilder.shop/resume-examples'}, ensure_ascii=False)
(ROOT / 'resume-examples.html').write_text(shell('resume-examples', 'Résumé examples by job', 'Résumé examples for security officers, police officers, warehouse workers, logistics coordinators, IT help desk and administrative assistants, with tips for veterans.', hub, hub_ld))
about = ('<p class="eyebrow">ABOUT</p><h1>Résumés built from your real experience.</h1>'
         '<p class="lead">CareerLaunch AI is a small, independent business. It was built for people who need a strong résumé without paying a writer hundreds of dollars or getting caught in a subscription they forgot to cancel, with veterans and federal job seekers especially in mind.</p>'
         '<div class="growth-article"><section><h2>What we believe</h2><ul>'
         '<li><strong>Your facts, written clearly.</strong> Every line is based on experience you supply. We don\'t invent job titles, certifications, numbers or results.</li>'
         '<li><strong>No trap pricing.</strong> Your first résumé is free. The $4.99 pass ends after 7 days and never renews. Subscriptions are clearly labeled and easy to cancel.</li>'
         '<li><strong>Federal résumés done properly.</strong> Hours per week, month/year dates and the two-page limit are built in, because USAJOBS applications need them.</li>'
         '<li><strong>Your information stays private.</strong> We don\'t sell your résumé or use it for advertising. Read the <a class="text-link" href="/privacy.html">privacy policy</a>.</li></ul></section>'
         '<section><h2>Free tools anyone can use</h2><p>The <a class="text-link" href="/job-match-checker">job match checker</a>, <a class="text-link" href="/cover-letter-check">cover letter check</a>, <a class="text-link" href="/federal-experience-planner">federal experience planner</a> and <a class="text-link" href="/resume-examples">résumé examples</a> are free with no account.</p></section>'
         '<section><h2>Also from us</h2><p><a class="text-link" href="https://www.vetassistance.org/">Veteran Benefits Assistance</a> offers free tools that help veterans understand VA decision letters and prepare for C&amp;P exams. <a class="text-link" href="https://createdocuments.org/">CreateDocuments</a> makes Excel, Word and PDF files for small businesses.</p></section>'
         '<section><h2>Get in touch</h2><p>Questions or something not working? Use the <a class="text-link" href="/contact">contact page</a>. A person reads every message.</p></section></div>')
about_ld = json.dumps({'@context': 'https://schema.org', '@type': 'AboutPage', 'name': 'About CareerLaunch AI', 'url': 'https://resumebuilder.shop/about'}, ensure_ascii=False)
(ROOT / 'about.html').write_text(shell('about', 'About CareerLaunch AI', 'Who builds CareerLaunch AI, what we believe about honest résumés and pricing, and how we handle your information.', about, about_ld))
(ROOT / 'lib' / 'job-pages.json').write_text(json.dumps(['resume-examples', 'about'] + [j['slug'] for j in JOBS], indent=1))
print('Built', len(JOBS), 'job example pages and the résumé examples hub.')

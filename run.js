/* "Run one yourself": a small rules engine over sample documents. Every result
   below is computed from the document text. Scroll is the agent's clock, and the
   run cannot finish until the visitor clicks. No model is called here. */
(function () {
  'use strict';

  var money = function (n) { return n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
  var num = function (s) { return parseFloat(s.replace(/,/g, '')); };

  var PO_BOOK = { '8812': { vendor: 'Northlane Supply', approved: 3200 } };

  var HELP = [
    { title: 'Help doc: Refunds and duplicate charges', words: ['charged', 'charge', 'twice', 'refund', 'duplicate', 'billing'], says: 'duplicate charges are refunded within 3 working days' },
    { title: 'Help doc: Changing your delivery address', words: ['address', 'delivery', 'shipping'], says: 'addresses can change until the order ships' },
    { title: 'Help doc: Resetting your password', words: ['password', 'login', 'locked'], says: 'reset links stay valid for one hour' }
  ];

  var TASKS = [
    {
      id: 'invoice', label: 'Invoice', sub: 'PDF by email', name: 'invoice-NL-4471.pdf',
      brief: 'the invoice intake demo',
      doc: 'Vendor: Northlane Supply\nInvoice: NL-4471\nPurchase order: 8812\n\nHosting, October            1,250.00\nLicences, 40 seats          2,080.00\nSupport retainer              500.00\n\nTotal due                   3,830.00',
      run: function (d) {
        var lines = d.match(/^.+\s{2,}[\d,]+\.\d\d$/gm).filter(function (l) { return !/^Total/.test(l); });
        var sum = lines.reduce(function (a, l) { return a + num(l.match(/[\d,]+\.\d\d$/)[0]); }, 0);
        var total = num(d.match(/Total due\s+([\d,.]+)/)[1]);
        var poId = d.match(/Purchase order: (\d+)/)[1];
        var po = PO_BOOK[poId];
        var over = total - po.approved;
        return {
          steps: [
            { t: 'Read the PDF', r: 'Found vendor, purchase order and ' + lines.length + ' line items.', m: ['Northlane Supply', 'Purchase order: 8812'] },
            { t: 'Added up the lines', r: 'Lines come to ' + money(sum) + (sum === total ? ', which matches the printed total.' : ', which differs from the printed total.'), m: [money(total)] },
            { t: 'Looked up the purchase order', r: 'PO ' + poId + ' approves ' + money(po.approved) + ' for ' + po.vendor + '.', m: ['Purchase order: 8812'] },
            { t: 'Compared the amounts', r: 'The total runs ' + money(over) + ' over the approved order.', m: [], held: ['Total due                   ' + money(total)] }
          ],
          viz: [{ l: 'Approved on PO ' + poId, v: po.approved, t: money(po.approved) }, { l: 'Invoice total', v: total, t: money(total), cut: po.approved }],
          q: 'This runs ' + money(over) + ' over PO ' + poId + '. File it anyway?',
          yes: 'File it', no: 'Send it back',
          yesR: 'Filed to the accounts sheet with your approval noted against the ' + money(over) + '.',
          noR: 'Drafted a note to ' + po.vendor + ' asking for a corrected invoice. Nothing was filed.'
        };
      }
    },
    {
      id: 'lead', label: 'Lead', sub: 'Website form', name: 'form-submission, 9:42 am',
      brief: 'the lead qualification demo',
      doc: 'Name: Maya Okafor\nCompany: Brightpath Dental\n\nWe run four clinics and our front desk spends hours confirming appointments by phone. We would like to start this month, budget around $3k.',
      run: function (d) {
        var checks = [
          { label: 'more than one site', pts: 30, hit: /(two|three|four|five|six|\d+) (clinics|locations|sites|stores)/i, m: 'four clinics' },
          { label: 'budget of $1k or more', pts: 30, hit: /\$\s?([1-9]\d*)k/i, m: '$3k' },
          { label: 'start date inside 30 days', pts: 26, hit: /this month|next week|asap/i, m: 'this month' },
          { label: 'names a tool they use now', pts: 14, hit: /hubspot|salesforce|pipedrive|zendesk/i, m: '' }
        ];
        var met = checks.filter(function (c) { return c.hit.test(d); });
        var missed = checks.filter(function (c) { return !c.hit.test(d); });
        var score = met.reduce(function (a, c) { return a + c.pts; }, 0);
        var first = d.match(/Name: (\w+)/)[1];
        return {
          steps: [
            { t: 'Read the form', r: 'Pulled the company and the request.', m: ['Maya Okafor', 'Brightpath Dental'] },
            { t: 'Looked for buying signals', r: 'Met: ' + met.map(function (c) { return c.label; }).join(', ') + '.', m: met.map(function (c) { return c.m; }) },
            { t: 'Scored the fit', r: score + ' out of 100. Missed: ' + missed.map(function (c) { return c.label; }).join(', ') + '.', m: [] },
            { t: 'Drafted a reply', r: '"Hi ' + first + ', reminders across four clinics is a good fit. Does Thursday work for a 20-minute call?"', m: [] }
          ],
          viz: checks.map(function (c) { var ok = c.hit.test(d); return { l: c.label, v: ok ? c.pts : 0, max: 30, t: ok ? '+' + c.pts : '0', off: !ok }; }),
          q: 'Fit score ' + score + '. Send this reply to ' + first + '?',
          yes: 'Approve and send', no: 'Hold it',
          yesR: 'Reply sent. Lead logged in the CRM with score ' + score + ', and your team chat got an alert.',
          noR: 'Nothing went out. The lead sits in your queue with the draft attached.'
        };
      }
    },
    {
      id: 'ticket', label: 'Ticket', sub: 'Support inbox', name: 'ticket from Sam Doyle',
      brief: 'the support triage demo',
      doc: 'Subject: Charged twice for order 10482\n\nHi, my card was charged twice for the same order yesterday. Can you refund one of them today?',
      run: function (d) {
        var text = d.toLowerCase();
        var topic = /charged|refund|invoice/.test(text) ? 'Billing' : /address|delivery/.test(text) ? 'Delivery' : 'General';
        var urgent = /today|urgent|twice/.test(text);
        var best = HELP.map(function (h) {
          return { h: h, n: h.words.filter(function (w) { return text.indexOf(w) >= 0; }).length };
        }).sort(function (a, b) { return b.n - a.n; })[0];
        var order = d.match(/order (\d+)/)[1];
        return {
          steps: [
            { t: 'Tagged the ticket', r: 'Topic: ' + topic + '. Urgency: ' + (urgent ? 'high' : 'normal') + '.', m: ['Charged twice', 'today'] },
            { t: 'Pulled the order', r: 'Order ' + order + ' found in the store records.', m: ['order 10482'] },
            { t: 'Searched the help docs', r: best.h.title + ', with ' + best.n + ' matching terms.', m: ['refund'] },
            { t: 'Drafted an answer', r: '"Hi Sam, sorry about that. ' + best.h.says.charAt(0).toUpperCase() + best.h.says.slice(1) + '. I have started yours for order ' + order + '."', m: [] }
          ],
          viz: HELP.map(function (h) { var n = h.words.filter(function (w) { return text.indexOf(w) >= 0; }).length; return { l: h.title.replace('Help doc: ', ''), v: n, max: 6, t: n + ' terms', off: !n }; }),
          q: 'Urgent ' + topic.toLowerCase() + ' ticket. Send this answer to Sam?',
          yes: 'Approve and send', no: 'Rewrite it',
          yesR: 'Answer sent and ticket closed, with the help doc section cited in the notes.',
          noR: 'Nothing reached the customer. The draft is open for you to edit.'
        };
      }
    },
    {
      id: 'resume', label: 'Resume', sub: 'Upload', name: 'resume-priya-nair.pdf',
      brief: 'the Job Vista resume demo',
      doc: 'Priya Nair\npriya.nair@example.com  +91 98000 12345\nSurat, Gujarat\n\nSales Executive, 4 years\nRetail sales, CRM, Excel, team training',
      run: function (d) {
        var email = d.match(/[\w.]+@[\w.]+/)[0];
        var phone = d.match(/\+91[\s\d]+\d/)[0];
        var known = ['Retail sales', 'CRM', 'Excel', 'team training', 'Python'];
        var skills = known.filter(function (s) { return d.indexOf(s) >= 0; });
        var years = d.match(/(\d+) years/)[1];
        var hasNotice = /notice/i.test(d);
        return {
          steps: [
            { t: 'Read the file', r: 'Text extracted, ' + d.split('\n').filter(Boolean).length + ' lines.', m: ['Priya Nair'] },
            { t: 'Pulled the contact details', r: email + ', ' + phone + '.', m: [email, phone] },
            { t: 'Tagged skills and experience', r: skills.length + ' skills, ' + years + ' years in sales.', m: skills },
            { t: 'Checked for gaps', r: hasNotice ? 'All required fields found.' : 'Notice period not found anywhere in the file.', m: [], held: ['Sales Executive, 4 years'] }
          ],
          viz: [['Name', 1], ['Email', email], ['Phone', phone], ['Skills', skills.length], ['Experience', years], ['Notice period', hasNotice]].map(function (x) { return { l: x[0], v: x[1] ? 1 : 0, max: 1, t: x[1] ? '✓ found' : 'missing', warn: !x[1] }; }),
          q: 'Notice period is missing. Ask Priya?',
          yes: 'Ask on WhatsApp', no: 'I\'ll fill it in',
          yesR: 'Question sent on WhatsApp. The profile is saved with one open field.',
          noR: 'A recruiter gets the field to complete. The profile stays in draft.'
        };
      }
    }
  ];

  var $ = function (id) { return document.getElementById(id); };
  var act = $('run');
  var tasksEl = $('tasks'), logEl = $('log'), railEl = $('rail'), docEl = $('doc-body'), vizEl = $('viz');
  var statusEl = $('agent-status'), decisionEl = $('decision'), outcomeEl = $('outcome'), skipEl = $('skip');

  var current = null, result = null, shown = 0, forced = false, decided = null, lastRun = null, target = 0;

  function esc(s) { return s.replace(/[&<>]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]; }); }

  function renderDoc() {
    var marks = [], held = [];
    result.steps.slice(0, shown).forEach(function (s) {
      marks = marks.concat(s.m || []);
      held = held.concat(s.held || []);
    });
    var html = esc(current.doc);
    held.forEach(function (m) { if (m) html = html.replace(esc(m), '<mark class="held">' + esc(m) + '</mark>'); });
    marks.forEach(function (m) { if (m && !held.some(function (h) { return h.indexOf(m) >= 0; })) html = html.replace(esc(m), '<mark>' + esc(m) + '</mark>'); });
    docEl.innerHTML = html;
    renderViz();
  }

  // The chart reads the same computed values, and appears from the second step.
  function renderViz() {
    var on = shown >= 2;
    vizEl.classList.toggle('on', on);
    if (!on) return;
    var max = Math.max.apply(null, result.viz.map(function (x) { return x.max || x.v; }));
    vizEl.innerHTML = result.viz.map(function (x) {
      var w = x.v / max * 100, base = x.cut ? x.cut / max * 100 : w;
      return '<div class="viz__row' + (x.off ? ' off' : '') + (x.warn ? ' warn' : '') + '"><span>' + esc(x.l) + '</span><b>' + esc(x.t) + '</b>' +
        '<i class="viz__track"><i style="width:' + base + '%"></i>' + (x.cut ? '<i class="over" style="width:' + (w - base) + '%"></i>' : '') + '</i></div>';
    }).join('');
  }

  function setStatus(s, text) { statusEl.dataset.s = s; statusEl.textContent = text; }

  function renderStatus() {
    var n = result.steps.length;
    if (decided) { setStatus(decided === 'yes' ? 'done' : 'back', decided === 'yes' ? 'Done' : 'Sent back'); }
    else if (shown >= n) setStatus('wait', 'Waiting for you');
    else if (shown === 0) setStatus('run', 'Ready');
    else setStatus('run', 'Working');

    Array.prototype.forEach.call(railEl.children, function (el, i) {
      el.classList.toggle('on', i < n ? i < shown : (shown >= n));
    });
    var waiting = shown >= n && !decided;
    decisionEl.hidden = !waiting;
    outcomeEl.hidden = !decided;
    skipEl.hidden = shown >= n;
  }

  function addStep(i) {
    var s = result.steps[i];
    var li = document.createElement('li');
    var b = document.createElement('b'); b.textContent = s.t;
    var sp = document.createElement('span'); sp.textContent = s.r;
    li.appendChild(b); li.appendChild(sp);
    logEl.appendChild(li);
  }

  function select(task) {
    current = task;
    result = task.run(task.doc);
    shown = 0; forced = false; decided = null;
    logEl.innerHTML = '';
    railEl.innerHTML = '';
    result.steps.forEach(function () { railEl.appendChild(document.createElement('i')); });
    var gate = document.createElement('i'); gate.className = 'gate'; railEl.appendChild(gate);
    $('doc-name').textContent = task.name;
    $('decision-q').textContent = result.q;
    $('approve').textContent = result.yes;
    $('decline').textContent = result.no;
    Array.prototype.forEach.call(tasksEl.children, function (b) {
      b.setAttribute('aria-pressed', String(b.dataset.id === task.id));
    });
    renderDoc(); renderStatus();
  }

  TASKS.forEach(function (t) {
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'task-btn'; b.dataset.id = t.id;
    b.setAttribute('aria-pressed', 'false');
    b.textContent = t.label;
    var small = document.createElement('small'); small.textContent = t.sub; b.appendChild(small);
    b.addEventListener('click', function () { select(t); });
    tasksEl.appendChild(b);
  });

  function decide(which) {
    decided = which;
    lastRun = current;
    $('outcome-text').textContent = which === 'yes' ? result.yesR : result.noR;
    renderStatus();
    outcomeEl.querySelector('a').focus({ preventScroll: true });
    prefill();
  }
  $('approve').addEventListener('click', function () { decide('yes'); });
  $('decline').addEventListener('click', function () { decide('no'); });
  skipEl.addEventListener('click', function () { forced = true; tick(); $('approve').focus({ preventScroll: true }); });

  // Scroll sets how far the agent may go. Steps appear one at a time toward that.
  function readTarget() {
    var r = act.getBoundingClientRect(), travel = r.height - innerHeight;
    var p = travel > 0 ? Math.max(0, Math.min(1, -r.top / travel)) : 1;
    var n = result.steps.length;
    return forced ? n : Math.min(n, Math.ceil(Math.max(0, p - 0.03) / 0.62 * n));
  }

  function tick() {
    target = readTarget();
    if (forced) { while (shown < target) addStep(shown++); renderDoc(); renderStatus(); return; }
    if (shown < target) { addStep(shown++); renderDoc(); renderStatus(); }
  }
  setInterval(tick, 340);

  // The choice carries into the contact field until the visitor types there.
  var input = $('task-input'), touched = false;
  input.addEventListener('input', function () { touched = true; });
  function prefill() {
    if (touched || !lastRun) return;
    input.value = 'I ran ' + lastRun.brief + ' on your site. We have something similar: ';
  }

  $('task-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var body = input.value.trim() || 'A project I want to automate: ';
    location.href = 'mailto:hello@rutvikautomates.com?subject=' + encodeURIComponent('A project to automate') + '&body=' + encodeURIComponent(body);
  });

  // The status bar: stages behind you are done, the one you're in is current.
  var stageSecs = Array.prototype.slice.call(document.querySelectorAll('[data-stage]'));
  var order = ['Intake', 'Run it', 'Work', 'Record', 'Safeguards', 'Process', 'About', 'Your project'];
  var links = Array.prototype.slice.call(document.querySelectorAll('#stages a'));
  var currentEl = $('current'), menu = $('menu'), lastStage = null;

  function updateBar() {
    var mid = innerHeight * 0.5, name = 'Intake';
    stageSecs.forEach(function (s) { if (s.getBoundingClientRect().top <= mid) name = s.dataset.stage; });
    if (name === lastStage) return;
    lastStage = name;
    var idx = order.indexOf(name);
    links.forEach(function (a) {
      var i = order.indexOf(a.dataset.go);
      a.classList.toggle('done', i < idx);
      if (i === idx) a.setAttribute('aria-current', 'step'); else a.removeAttribute('aria-current');
    });
    currentEl.textContent = name;
  }
  addEventListener('scroll', updateBar, { passive: true });
  menu.addEventListener('click', function (e) { if (e.target.tagName === 'A') menu.open = false; });

  select(TASKS[0]);
  // Heights are final once the engine has mounted.
  addEventListener('load', function () { lastStage = null; updateBar(); });
  addEventListener('resize', function () { lastStage = null; updateBar(); }, { passive: true });
})();

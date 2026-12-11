import Lenis from 'lenis';
import './styles/main.css';
import { WritopediaScene } from './scene/WritopediaScene';

interface ScrollLandmark {
  y: number;
  progress: number;
}

function buildScrollLandmarks(): ScrollLandmark[] {
  const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
  const topOf = (selector: string): number | null => {
    const el = document.querySelector<HTMLElement>(selector);
    return el ? el.offsetTop : null;
  };

  const raw: ScrollLandmark[] = [{ y: 0, progress: 0 }];
  const anchors: Array<[string, number, number]> = [
    ['#clients', 0, 0.15],
    ['#services', -220, 0.385],
    ['#process', -280, 0.5],
    ['#stats', 0, 0.63],
    ['#testimonials', -160, 0.76],
    ['#cta', -420, 0.815],
    ['#cta', 0, 0.94],
  ];

  for (const [selector, offset, progress] of anchors) {
    const y = topOf(selector);
    if (y === null) continue;
    const clampedY = Math.max(0, Math.min(maxScroll - 1, y + offset));
    const prev = raw[raw.length - 1];
    if (clampedY > prev.y) {
      raw.push({ y: clampedY, progress });
    }
  }

  raw.push({ y: maxScroll, progress: 1 });
  return raw;
}

function mapScrollToProgress(scrollY: number, landmarks: ScrollLandmark[]): number {
  if (landmarks.length === 0) return 0;
  if (scrollY <= landmarks[0].y) return landmarks[0].progress;
  const last = landmarks[landmarks.length - 1];
  if (scrollY >= last.y) return last.progress;

  for (let i = 0; i < landmarks.length - 1; i++) {
    const a = landmarks[i];
    const b = landmarks[i + 1];
    if (scrollY >= a.y && scrollY <= b.y) {
      const span = Math.max(1, b.y - a.y);
      const t = (scrollY - a.y) / span;
      return a.progress + (b.progress - a.progress) * t;
    }
  }
  return last.progress;
}

function validateField(name: string, value: string): string {
  const trimmed = value.trim();
  if (name === 'name' && !trimmed) return 'Please enter your name.';
  if (name === 'brand' && !trimmed) return 'Please enter your brand name.';
  if (name === 'email') {
    if (!trimmed) return 'Please enter your email address.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed)) {
      return 'Please enter a valid email address.';
    }
  }
  if (name === 'phone') {
    if (!trimmed) return 'Please enter your mobile number.';
    const digits = trimmed.replace(/\D/g, '');
    if (!/^[+\d()\s-]{7,24}$/.test(trimmed) || digits.length < 7 || digits.length > 15) {
      return 'Please enter a valid mobile number (7-15 digits).';
    }
  }
  return '';
}

function setupContactForm(): void {
  const form = document.getElementById('contact-form') as HTMLFormElement | null;
  const statusEl = document.getElementById('contact-status');
  if (!form || !statusEl) return;

  const submitBtn = form.querySelector<HTMLButtonElement>('.contact-submit');
  const submitLabel = form.querySelector<HTMLElement>('.contact-submit__label');

  const setFieldError = (fieldName: string, message: string) => {
    const input = form.elements.namedItem(fieldName) as HTMLInputElement | HTMLTextAreaElement | null;
    const fieldWrap = input?.closest('.contact-field');
    const errEl = form.querySelector<HTMLElement>(`[data-error-for="${fieldName}"]`);
    if (fieldWrap && errEl) {
      fieldWrap.classList.toggle('has-error', Boolean(message));
      errEl.textContent = message;
    }
  };

  const setStatus = (kind: 'success' | 'error' | null, message = '') => {
    statusEl.classList.remove('is-success', 'is-error');
    if (!kind) {
      statusEl.setAttribute('hidden', '');
      statusEl.textContent = '';
      return;
    }
    statusEl.classList.add(kind === 'success' ? 'is-success' : 'is-error');
    statusEl.textContent = message;
    statusEl.removeAttribute('hidden');
  };

  ['name', 'brand', 'email', 'phone'].forEach((fieldName) => {
    const input = form.elements.namedItem(fieldName) as HTMLInputElement | null;
    input?.addEventListener('input', () => {
      if (input.closest('.contact-field')?.classList.contains('has-error')) {
        setFieldError(fieldName, validateField(fieldName, input.value));
      }
    });
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    setStatus(null);

    const data = new FormData(form);
    const payload = {
      name: String(data.get('name') ?? '').trim(),
      brand: String(data.get('brand') ?? '').trim(),
      email: String(data.get('email') ?? '').trim(),
      phone: String(data.get('phone') ?? '').trim(),
      details: String(data.get('details') ?? '').trim(),
      budget: String(data.get('budget') ?? '').trim(),
    };

    let hasErrors = false;
    (['name', 'brand', 'email', 'phone'] as const).forEach((key) => {
      const err = validateField(key, payload[key]);
      setFieldError(key, err);
      if (err) hasErrors = true;
    });

    if (hasErrors) {
      setStatus('error', 'Please check the highlighted fields before sending.');
      return;
    }

    const envEndpoint = (import.meta as unknown as { env?: Record<string, string> }).env
      ?.VITE_CONTACT_ENDPOINT;
    const endpoint = envEndpoint || form.dataset.endpoint || 'https://formsubmit.co/ajax/hello@writopedia.com';

    if (submitBtn) submitBtn.disabled = true;
    if (submitLabel) submitLabel.textContent = 'Sending...';

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          _subject: `New Project Inquiry from ${payload.name} (${payload.brand})`,
          name: payload.name,
          brand: payload.brand,
          email: payload.email,
          phone: payload.phone,
          details: payload.details || 'Not provided',
          budget: payload.budget || 'Not specified',
        }),
      });

      const body = await response.json().catch(() => null);
      if (!response.ok || body?.success === 'false' || body?.success === false) {
        throw new Error(body?.message || `Request failed with status ${response.status}`);
      }

      form.reset();
      (['name', 'brand', 'email', 'phone'] as const).forEach((k) => setFieldError(k, ''));
      setStatus(
        'success',
        'Thank you! Your project details have been sent to hello@writopedia.com. We will get back to you shortly.'
      );
    } catch {
      setStatus(
        'error',
        'We could not send your inquiry right now. Please try again or email us directly at hello@writopedia.com.'
      );
    } finally {
      if (submitBtn) submitBtn.disabled = false;
      if (submitLabel) submitLabel.textContent = 'Send Message';
    }
  });
}

function setupLegalModal(): void {
  const modal = document.getElementById('legal-modal');
  const titleEl = document.getElementById('legal-modal-title');
  const bodyEl = document.getElementById('legal-modal-body');
  if (!modal || !titleEl || !bodyEl) return;

  const contentMap: Record<'terms' | 'privacy', { title: string; paragraphs: string[] }> = {
    terms: {
      title: 'Terms of Service',
      paragraphs: [
        'By submitting a project inquiry through Writopedia, you agree that project estimates, timelines, and deliverables remain subject to mutual scope confirmation in writing.',
        'All creative concepts, workflows, and proposals shared during discovery remain confidential to both parties.',
      ],
    },
    privacy: {
      title: 'Privacy Policy',
      paragraphs: [
        'Writopedia collects your name, brand name, email, mobile number, and project details solely to respond to your inquiry and prepare project recommendations.',
        'We never sell or rent your contact details to third parties. To update or delete your inquiry data, write to hello@writopedia.com.',
      ],
    },
  };

  const close = () => modal.setAttribute('hidden', '');

  document.querySelectorAll<HTMLElement>('[data-legal]').forEach((link) => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      const key = link.dataset.legal === 'privacy' ? 'privacy' : 'terms';
      const entry = contentMap[key];
      titleEl.textContent = entry.title;
      bodyEl.innerHTML = entry.paragraphs.map((p) => `<p>${p}</p>`).join('');
      modal.removeAttribute('hidden');
    });
  });

  modal.querySelectorAll<HTMLElement>('[data-close-legal]').forEach((el) => {
    el.addEventListener('click', close);
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !modal.hasAttribute('hidden')) close();
  });
}

async function bootstrap() {
  const canvas = document.getElementById('webgl-canvas') as HTMLCanvasElement | null;
  if (!canvas) return;

  const scene = new WritopediaScene(canvas);
  await scene.loadModels();
  scene.start();

  const isMobile = window.innerWidth < 768;
  const lenis = isMobile
    ? null
    : new Lenis({
        duration: 1.2,
        easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
        smoothWheel: true,
      });

  let landmarks = buildScrollLandmarks();
  const refreshLandmarks = () => {
    landmarks = buildScrollLandmarks();
    lenis?.resize();
  };

  const updateScroll = (scrollY: number) => {
    scene.setScrollProgress(mapScrollToProgress(scrollY, landmarks));
  };

  window.addEventListener('load', () => {
    refreshLandmarks();
    updateScroll(lenis ? lenis.scroll : window.scrollY);
  });

  let lastWinW = window.innerWidth;
  let lastWinH = window.innerHeight;
  window.addEventListener('resize', () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    if (w < 768 && w === lastWinW && Math.abs(h - lastWinH) < 160) return;
    lastWinW = w;
    lastWinH = h;
    refreshLandmarks();
    updateScroll(lenis ? lenis.scroll : window.scrollY);
  });

  if (lenis) {
    lenis.on('scroll', ({ scroll }: { scroll: number }) => {
      updateScroll(scroll);
    });
    const raf = (time: number) => {
      lenis.raf(time);
      requestAnimationFrame(raf);
    };
    requestAnimationFrame(raf);
  } else {
    window.addEventListener(
      'scroll',
      () => updateScroll(window.scrollY),
      { passive: true }
    );
  }

  updateScroll(window.scrollY);

  const menuBtn = document.querySelector<HTMLButtonElement>('.mobile-menu-btn');
  const drawer = document.querySelector<HTMLElement>('.mobile-drawer');

  if (menuBtn && drawer) {
    menuBtn.addEventListener('click', () => {
      const open = drawer.hasAttribute('hidden');
      if (open) {
        drawer.removeAttribute('hidden');
        menuBtn.setAttribute('aria-expanded', 'true');
      } else {
        drawer.setAttribute('hidden', '');
        menuBtn.setAttribute('aria-expanded', 'false');
      }
    });
  }

  document.querySelectorAll<HTMLElement>('[data-scroll-to]').forEach((el) => {
    el.addEventListener('click', (e) => {
      const targetSel = el.dataset.scrollTo;
      if (!targetSel) return;
      const target = document.querySelector<HTMLElement>(targetSel);
      if (!target) return;

      e.preventDefault();
      if (drawer && menuBtn && !drawer.hasAttribute('hidden')) {
        drawer.setAttribute('hidden', '');
        menuBtn.setAttribute('aria-expanded', 'false');
      }

      const offset = targetSel === '#hero' || targetSel === '#about' ? 0 : -80;
      if (lenis) {
        lenis.scrollTo(target, { offset });
      } else {
        const y = target.getBoundingClientRect().top + window.scrollY + offset;
        window.scrollTo({ top: y, behavior: 'smooth' });
      }
    });
  });

  // Single-open FAQ accordion in Questions section
  const faqItems = Array.from(document.querySelectorAll<HTMLElement>('.faq-item'));
  faqItems.forEach((item) => {
    const trigger = item.querySelector<HTMLButtonElement>('.faq-trigger');
    if (!trigger) return;

    trigger.addEventListener('click', () => {
      const willOpen = !item.classList.contains('is-open');

      faqItems.forEach((other) => {
        other.classList.remove('is-open');
        const otherBtn = other.querySelector<HTMLButtonElement>('.faq-trigger');
        otherBtn?.setAttribute('aria-expanded', 'false');
      });

      if (willOpen) {
        item.classList.add('is-open');
        trigger.setAttribute('aria-expanded', 'true');
      }

      window.setTimeout(refreshLandmarks, 340);
    });
  });

  setupContactForm();
  setupLegalModal();
}

bootstrap().catch(console.error);

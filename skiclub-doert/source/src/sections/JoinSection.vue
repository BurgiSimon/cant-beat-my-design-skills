<script setup>
// The ticket for the next member. Whoever writes a name on it gets the first message to the club for free.
import { computed, ref } from 'vue'
import AppIcon from '@/components/AppIcon.vue'
import BootIcon from '@/components/brand/BootIcon.vue'
import { club, contactLink } from '@/data/club.js'

const seat = club.members + 1
const contact = contactLink('Hoi Skiclub')
const support = contactLink('Gönner oder Sponsor')

const perks = [
  'Eine Mütze. Eine NEUE. (GV-Beschluss 2026)',
  'Skitage, Feste und Vereinsreise',
  `${club.members} neue Kollegen auf einen Schlag`,
]

const others = [
  {
    title: 'Gönner werden',
    text: 'Der Skiclub soll auf eigenen Beinen stehen und finanziert sich über seine Anlässe\u00a0– und über Leute, die uns den Rücken stärken.',
    note: 'Ewige Dankbarkeit, mindestens bis zur nächsten GV.',
  },
  {
    title: 'Sponsor werden',
    text: 'Für unsere neuen Club-Skijacken suchen wir noch einen Sponsor. Dein Logo fährt mit\u00a0– auf jeder Piste, an jedem Fest, in jedem Gruppenfoto.',
    note: 'Sympathiepunkte im ganzen Gäu.',
  },
]

const name = ref('')
/** null: not tried yet, false: the browser said no */
const copied = ref(null)
const message = computed(() => {
  const who = name.value.trim()
  return who && `Hoi zäme, i bi ${who} und hätt gärn Platz Nr. ${seat}.`
})

/** Goes along with the link to Instagram, which cannot take a text with it. */
async function copyMessage() {
  if (!message.value || contact.kind !== 'instagram') return
  try {
    await navigator.clipboard.writeText(message.value)
    copied.value = true
  } catch {
    copied.value = false
  }
}
</script>

<template>
  <section id="mitmachen" class="section join on-dark" aria-labelledby="join-title">
    <BootIcon class="join__boot" />
    <div class="section__in join__in">
      <div class="join__head">
        <h2 id="join-title">Platz Nr. {{ seat }} <br />isch no frei.</h2>
        <p>
          Du bist {{ club.minAge }}+, fährst gern Ski&nbsp;– oder zumindest gern mit&nbsp;– und hast
          Lust auf Feste, Jass und gute Gesellschaft? Dann komm an einen Anlass und lern uns kennen.
          Wir sind die mit den Fleecejacken.
        </p>
      </div>

      <div class="card">
        <p class="card__head">
          <span class="card__number display">{{ seat }}</span>
          <span class="card__kind display">Mitglied</span>
          <span class="card__season">Saison <br />{{ club.season }}</span>
        </p>
        <div class="card__body">
          <label class="card__name needs-script">
            <span>Name</span>
            <input
              v-model="name"
              class="hand"
              type="text"
              maxlength="24"
              autocomplete="given-name"
              autocapitalize="words"
              enterkeyhint="done"
              placeholder="Da chönntsch du stoh"
              @input="copied = null"
              @keydown.enter="$event.target.blur()"
            />
          </label>
          <ul role="list">
            <li v-for="perk in perks" :key="perk"><AppIcon name="check" />{{ perk }}</li>
          </ul>
          <a class="btn" :href="contact.href" v-bind="contact.attrs" @click="copyMessage">
            <AppIcon v-if="contact.kind === 'instagram'" name="instagram" />
            {{ contact.kind === 'instagram' ? 'Meld di uf Instagram' : 'Meld di' }}
          </a>
          <p v-if="message && contact.kind === 'instagram'" class="card__message" role="status">
            <template v-if="copied">Kopiert. In der Nachricht nur noch einfügen:</template>
            <template v-else-if="copied === false"
              >Kopieren hat nicht geklappt. Schreib uns einfach:</template
            >
            <template v-else>Beim Antippen kopieren wir dir gleich den Text dazu:</template>
            {{ ' ' }}<span>«{{ message }}»</span>
          </p>
        </div>
      </div>

      <div class="join__others">
        <div v-for="other in others" :key="other.title">
          <h3>{{ other.title }}</h3>
          <p>{{ other.text }}</p>
          <p class="hand">{{ other.note }}</p>
        </div>
        <div class="join__write">
          <a class="btn btn--line" :href="support.href" v-bind="support.attrs">Schreib uns</a>
          <p>
            Aber Achtung: «Bei zu vielen Gönnern wäre ein Gönner-Apéro die Folge.» Kein Witz, steht
            so im GV-Protokoll 2026.
          </p>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
.join {
  position: relative;
  background: var(--red);
  color: #fff;
}

.join__boot {
  position: absolute;
  top: -30px;
  right: -34vw;
  color: #dd4438;
  font-size: 116vw;
  rotate: 8deg;
}

.join__in {
  position: relative;
}

.join__head p {
  margin-top: 16px;
  font-weight: 500;
}

/* --- the ticket --- */

.card {
  --notch: 11px;

  margin: 28px -4px 0;
  border-radius: 16px;
  background: #fff;
  color: var(--ink);
  box-shadow: 0 24px 40px -22px rgb(60 6 0 / 0.75);
}

.card__head {
  display: flex;
  gap: 12px;
  align-items: center;
  min-height: 74px;
  padding-inline: 18px;
  border-radius: 16px 16px 0 0;
  background: var(--ink);
  color: #fff;
}

.card__number {
  font-size: 3.25rem;
}

.card__kind {
  flex: 1;
  font-size: 2.125rem;
}

.card__season {
  font-size: 0.8125rem;
  font-weight: 650;
  line-height: 1.2;
}

.card__body {
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 18px;
  padding: 22px 18px 24px;
}

.card__body::before {
  content: '';
  position: absolute;
  inset: -1px 0 auto;
  border-top: 2px dashed #fff;
}

.card__body::after {
  content: '';
  position: absolute;
  inset: calc(var(--notch) * -1) calc(var(--notch) * -1) auto;
  height: calc(var(--notch) * 2);
  background:
    radial-gradient(circle, var(--red) calc(var(--notch) - 0.5px), #0000 var(--notch)) left /
      calc(var(--notch) * 2) 100% no-repeat,
    radial-gradient(circle, var(--red) calc(var(--notch) - 0.5px), #0000 var(--notch)) right /
      calc(var(--notch) * 2) 100% no-repeat;
  pointer-events: none;
}

.card__name {
  display: flex;
  gap: 14px;
  align-items: baseline;
  border-bottom: 2px solid var(--ink);
  -webkit-text-size-adjust: 100%;
  text-size-adjust: 100%;
}

.card__name span {
  color: var(--muted);
  font-size: 0.9375rem;
}

.card__name input {
  flex: 1;
  min-width: 0;
  height: 48px;
  padding: 0;
  border: 0;
  border-radius: 0;
  background: none;
  font-size: min(8vw, 2rem);
}

.card__name input::placeholder {
  color: #7d858e;
  opacity: 1;
}

.card__name:focus-within {
  border-color: var(--piste-blue);
}

.card__name input:focus {
  outline: none;
}

.card li {
  display: flex;
  gap: 10px;
  padding-block: 3px;
  font-weight: 550;
  line-height: 1.35;
}

.card li .app-icon {
  margin-top: 0.05em;
  color: var(--red);
  stroke-width: 2.6;
}

.card .btn {
  min-height: 54px;
  font-size: 1.125rem;
}

.card .btn:focus-visible {
  outline-color: var(--piste-blue);
}

.card__message {
  margin-top: -6px;
  color: var(--muted);
  font-size: 0.9375rem;
  line-height: 1.4;
}

.card__message span {
  user-select: all;
}

/* --- the others --- */

.join__others {
  display: grid;
  gap: 30px;
  margin-top: 44px;
}

.join__others h3 {
  font-size: min(10.5vw, 3.25rem);
}

.join__others p {
  margin-top: 9px;
}

.join__others .hand {
  font-size: 1.625rem;
}

.join__write .btn {
  border-color: #fff;
  color: #fff;
}

.join__write p {
  margin-top: 16px;
}

@media (min-width: 760px) {
  .join__boot {
    top: -6vw;
    right: auto;
    left: -10vw;
    font-size: 62vw;
  }

  .join__in {
    display: grid;
    grid-template-columns: minmax(0, 6fr) minmax(0, 5fr);
    gap: clamp(48px, 6vw, 88px) clamp(32px, 6vw, 96px);
    align-items: center;
  }

  .join__head p {
    margin-top: 26px;
    font-size: clamp(1.1875rem, 1.6vw, 1.4375rem);
  }

  .card {
    margin: 0;
    rotate: 1.5deg;
  }

  .card__name input {
    font-size: 1.375rem;
  }

  .join__others {
    grid-column: 1 / -1;
    grid-template-columns: 1fr 1fr;
    gap: 36px clamp(32px, 6vw, 96px);
    margin: 0;
  }

  .join__write {
    display: flex;
    grid-column: 1 / -1;
    gap: 28px;
    align-items: center;
  }

  .join__write .btn {
    flex: none;
  }

  .join__write p {
    margin-top: 0;
  }
}

@media (min-width: 960px) {
  .card__head {
    min-height: 104px;
    padding-inline: 28px;
  }

  .card__number {
    font-size: 4.5rem;
  }

  .card__kind {
    font-size: 3rem;
  }

  .card__season {
    font-size: 1rem;
  }

  .card__body {
    padding: 32px 28px 34px;
  }

  .card__name input {
    font-size: 2rem;
  }
}
</style>

# 1. Podstawowe informacje

%%CELL Nazwa projektu%%

myfleet: system zarządzania wnioskami o gwarancję kilometrową dla firmy
transportowej (wewnętrzna aplikacja webowa).

Projekt opiera się na systemie, który autor opracował dla firmy
transportowej. Nazwa firmy została zmieniona: w pracy firma i system występują
pod nazwą myfleet.

%%CELL Cel projektu%%

Gwarancja kilometrowa jest zobowiązaniem umownym wobec przewoźników
(podwykonawców): jeżeli pojazd w danym okresie przejechał mniej kilometrów,
niż gwarantuje umowa (limit km na dzień roboczy), przewoźnik otrzymuje
rekompensatę w EUR za różnicę. Proces ten nie miał dotąd wsparcia
systemowego. Istniał jedynie nieukończony prototyp w Google Apps Script
i Google Sheets, nigdy niewdrożony i bez danych produkcyjnych, który
posłużył wyłącznie jako referencja funkcjonalna.

Celem projektu jest zbudowanie od podstaw kompletnej aplikacji, która:

- prowadzi przewoźnika od zgłoszenia wyjazdu, przez złożenie wniosku,
  po decyzję i ewentualną reklamację,
- oblicza należną kwotę jednym, testowanym silnikiem, współdzielonym
  przez backend i frontend,
- rozdziela uprawnienia ośmiu ról (admin, pracownik, opiekun, planista,
  dyspozytor, przewoźnik, eksport, weryfikator),
- zapisuje każdą operację zmieniającą dane w dzienniku audytu, atomowo
  z samą zmianą,
- chroni dostęp logowaniem dwuskładnikowym (hasło + kod e-mail)
  lub kontem Google (pracownicy) oraz tokenami JWT,
- działa w kontenerach na jednym serwerze VPS z automatycznym wdrożeniem
  z GitHub Actions.

Problem rozwiązywany jest po stronie działu rozliczeń myfleet (czas
i błędy ręcznego liczenia, brak śladu rewizyjnego) oraz po stronie
przewoźników (przejrzystość naliczeń, jeden kanał składania wniosków
i reklamacji).

%%CELL Krótki opis projektu%%

System obsługuje dwa powiązane procesy: **delegację** (wyjazd pojazdu)
i **wniosek** o gwarancję.

1. Przewoźnik rejestruje wyjazd (pojazd, kierowca, naczepa, planowany
   termin). Weryfikator potwierdza faktyczny moment wyjazdu i powrotu
   oraz prowadzi dzienną tablicę przebiegów pojazdów.
2. Po powrocie przewoźnik składa wniosek: wskazuje wyjazd, okres, godziny
   i przebieg. System liczy dni robocze (bez niedziel, świąt i zakazów
   ruchu w UE, z Wielkanocą, z dniami ułamkowymi na brzegach okresu
   i zaliczanymi sobotami), mnoży je przez tygodniowy limit km/dzień
   i ważoną stawkę EUR/km, po czym wyznacza dopłatę.
3. Pracownik weryfikuje wniosek z podglądem przeliczenia na żywo
   i zapisuje weryfikację. Jeżeli kwota przekracza próg zależny od długości
   trasy, wniosek automatycznie czeka na autoryzację osoby decyzyjnej
   (e-mail oraz zrzut ekranu potwierdzenia).
4. Decyzja (akceptacja lub odrzucenie) trafia e-mailem do przewoźnika
   i zespołu. Przewoźnik może w ciągu 48 godzin złożyć jedną reklamację
   dotyczącą wyłącznie kwoty.

Wokół tego rdzenia działają: kartoteki floty (przewoźnicy, pojazdy,
naczepy, kierowcy, załączniki w magazynie S3) z terminami ważności
dokumentów i oznaczeniem brakujących danych, rejestr urządzeń GPS,
tygodniowe limity i stawki, import dziennych przebiegów z raportu systemu
GPS, kontrola floty dla opiekuna, panel KPI, raport tygodniowy, cykliczne
alerty (SLA weryfikacji, watchdog gwarancji, wygasające dokumenty, niski
przebieg) oraz interfejs w języku polskim i angielskim.

Stan projektu na 28.12.2026: 1654 pliki TypeScript (ok. 354 tys. linii,
w tym ok. 150 tys. w testach), 524 pliki testów, 28 modeli i 31 typów
wyliczeniowych Prisma, 87 migracji bazy danych, 35 kontrolerów i 188 endpointów
REST, 57 stron Next.js, 26 szablonów e-mail.

%%CELL Analiza konkurencji%%

Nie istnieje gotowy produkt, który modeluje gwarancję kilometrową jako
proces. Porównanie dotyczy więc klas rozwiązań, którymi firma mogłaby
zastąpić system dedykowany.

**Arkusz kalkulacyjny + Google Apps Script** (zastany prototyp).
Zalety: brak kosztów licencji, szybki start, znane środowisko.
Wady: brak kontroli dostępu per rola, brak transakcji i audytu, logika
w jednym pliku o ok. 7,5 tys. linii, hasła jawnym tekstem, limity czasu
wykonania GAS, brak testów.

**Systemy TMS** (fireTMS, interLAN SPEED, Trans.eu).
Zalety: dojrzałe moduły zleceń, floty i fakturowania, wsparcie producenta.
Wady: brak modułu gwarancji kilometrowej, licencja na każdego użytkownika
(także przewoźników zewnętrznych), ograniczona personalizacja workflow
i formuł, dane poza firmą.

**Telematyka** (Webfleet, Samsara).
Zalety: automatyczne przebiegi z GPS, pozycje pojazdów.
Wady: tylko źródło danych, brak wniosku, ról, decyzji i reklamacji;
abonament na każdy pojazd.

**Platformy low-code** (Airtable, Microsoft Power Apps).
Zalety: szybkie formularze i tablice, wbudowane workflow.
Wady: złożona formuła (dni ułamkowe, święta UE, ważona stawka) trudna
do utrzymania i testowania, licencje per użytkownik, uzależnienie
od dostawcy, słabe RBAC dla użytkowników zewnętrznych.

**myfleet** (niniejszy projekt).
Zalety: pełny proces gwarancji w jednym systemie, formuła w jednym miejscu
i pokryta testami, 8 ról z audytem każdej zmiany, brak licencji
per użytkownik, dane na własnym serwerze, gotowe miejsce na integrację
z TMS i GPS. Wady: koszt własnego rozwoju i utrzymania, zależność
od jednego zespołu, brak modułów TMS (zlecenia, fakturowanie), które nadal
żyją w innych systemach.

Wniosek: tylko system dedykowany pokrywa pełny proces gwarancji bez
licencji per użytkownik i z pełną kontrolą nad formułą oraz danymi; koszt
własnego rozwoju jest akceptowalny, bo proces jest stabilny i specyficzny
dla firmy. TMS i telematyka pozostają źródłami danych, nie konkurencją.
Pierwsza taka integracja już działa: weryfikator wczytuje dzienne przebiegi
z raportu systemu GPS (plik `.xlsx`).

%%CELL Wykaz zastosowanych technologii%%

Wersje według `package.json` i obrazów Docker na 28.12.2026:

- Node.js 20 LTS (obraz `node:20-alpine`), TypeScript 5.9
- NestJS 10.4 (backend)
- Prisma 5.22 (ORM), PostgreSQL 16 (baza danych)
- Redis 7 (cache, kody 2FA), BullMQ 5.78 (kolejki i zadania cykliczne)
- Next.js 15.5 (App Router), React 19.2 (frontend)
- Tailwind CSS 4.2, shadcn/ui (Radix) (style i komponenty)
- TanStack Query 5, React Hook Form 7, Zod 3.25 (stan, formularze,
  walidacja)
- next-intl 3 (PL/EN)
- Passport JWT 4, @nestjs/jwt 11, bcrypt, google-auth-library 10
  (uwierzytelnianie)
- Nodemailer 8, React Email 1, Gmail API (e-mail)
- AWS SDK v3 / S3 (MinIO w środowisku dev) (pliki)
- Jest 29 (api), Vitest 2 (shared, web) (testy)
- Docker, Docker Compose, Caddy 2, GitHub Actions (infrastruktura)

%%CELL Opis stosu technologicznego i uzasadnienie wybranych technologii%%

**Powiązania.** Przeglądarka uruchamia aplikację Next.js (`apps/web`),
która przez HTTPS wywołuje REST API NestJS (`apps/api`). Oba programy
importują pakiet `packages/shared` ze schematami Zod i logiką domenową,
a API dodatkowo pakiet `packages/database` z klientem Prisma. API korzysta
z PostgreSQL (dane i transakcje), Redis (kody 2FA, blokady, kolejki BullMQ),
magazynu S3 (załączniki) oraz Gmail API lub SMTP (poczta). Całość działa
w jednym stosie Docker Compose za odwrotnym proxy Caddy; po testach
w GitHub Actions serwer sam buduje obrazy i uruchamia nową wersję. Schemat warstw przedstawia rys. 1 w rozdziale 2.

**Uzasadnienie.** *TypeScript na całej długości*: backend, frontend
i pakiety współdzielone są pisane w jednym języku, więc schematy Zod
i logika domenowa są importowane po obu stronach. Typy DTO wyprowadza
`z.infer`, bez osobnej specyfikacji OpenAPI; API i formularze nie mogą
się rozjechać, bo nie przeszłoby to kompilacji. W aplikacji web pakiet
współdzielony importują 362 pliki, a 28 plików z formularzami używa tych samych
schematów przez `zodResolver`.

*NestJS* zamiast gołego Express lub Fastify: wymagania przekrojowe
projektu (uprawnienia, własność danych przewoźnika, audyt, walidacja) mapują się
wprost na dekoratory, guardy, interceptory i pipe'y. Kontroler deklaruje
`@RequirePermission(...)` i `@Audit(...)`, a reguły działają jednolicie
dla 188 endpointów.

*Prisma + PostgreSQL*: Prisma daje typowany klient i migracje
w repozytorium (87 migracji). PostgreSQL daje transakcje interaktywne,
typ `Decimal` dla kwot (pieniądze nigdy nie są liczbą
zmiennoprzecinkową), `JSONB` dla rozbicia obliczeń i wpisów audytu oraz
ograniczenia w bazie (jeden wniosek na wyjazd, jedna stawka na tydzień).
Model danych jest silnie relacyjny, więc baza relacyjna była naturalnym
wyborem.

*Redis + BullMQ*: Redis przechowuje kody 2FA z czasem życia, liczniki prób
i blokady. BullMQ obsługuje kolejkę e-mail z ponawianiem oraz zadania
cykliczne (między innymi digest SLA weryfikacji, raport tygodniowy, watchdog
gwarancji i alert o wygasających dokumentach).

*Next.js 15 + Tailwind + shadcn/ui*: grupy tras App Routera dają osobny
layout dla każdej roli. Tailwind i komponenty shadcn (kod we własnym
repozytorium, bez zależności od dostawcy) pozwalają odwzorować
projekt graficzny. TanStack Query buforuje dane serwera, React Hook Form
z Zod obsługuje formularze, next-intl zapewnia PL/EN na podstawie cookie.

*Docker + Caddy + GitHub Actions*: całość (api, web, PostgreSQL, Redis,
MinIO) działa w jednym stosie Compose na pojedynczym VPS, a Caddy zapewnia
automatyczne HTTPS. Obrazy budują się wieloetapowo (`deps`, `build`, `prod`)
na samym serwerze, bez zewnętrznego rejestru. Pipeline GitHub Actions
uruchamia kontrolę typów, lint aplikacji web, testy z prawdziwą bazą i build,
a po ich przejściu na gałęzi `main` łączy się z serwerem przez SSH kluczem, który
pozwala wykonać tylko skrypt wdrożenia. Przy 15–20 równoczesnych użytkownikach
pojedynczy serwer jest świadomym kompromisem kosztowym.

*Świadomie odrzucone*: Turborepo i pnpm (prostszy build w Dockerze z npm
workspaces), Vercel (dane firmowe pozostają na własnym serwerze), Swagger
(kontrakt żyje w Zod), zewnętrzny monitoring błędów (wystarczają logi Pino
w `docker logs`).

%%ENDTABLE%%

```{=openxml}
<w:p><w:pPr><w:spacing w:before="0" w:after="0"/></w:pPr><w:r><w:br w:type="page"/></w:r></w:p>
```

# 2. Kluczowe zagadnienia związane z realizacją projektu

## 2.1. Architektura monorepo i przepływ żądania

Aplikacja jest monorepo npm workspaces z czterema pakietami; kontrakt API żyje w pakiecie współdzielonym, a nie w zewnętrznej specyfikacji.

```
myfleet-app/
├── apps/api            NestJS: 53 moduły, 35 kontrolerów, 188 endpointów REST
├── apps/web            Next.js: 57 stron w grupach tras (public, carrier, employee,
│                       weryfikator, planista, dyspozytor, eksport)
├── packages/shared     schematy Zod (DTO), logika domenowa: km-calc, kalendarz UE,
│                       reguły wniosku i reklamacji
└── packages/database   Prisma: schema (28 modeli), 87 migracji, seed
```

![Rys. 1. Architektura systemu: cztery pakiety monorepo i usługi zewnętrzne. Pakiet `shared` jest importowany zarówno przez przeglądarkę, jak i przez API.](img/rys-architektura.png){width=13cm}

Żądanie z przeglądarki przechodzi przez guardy, walidację Zod i interceptor audytu, zanim dotknie bazy.

**Kontrakt najpierw.** Każdy endpoint waliduje ciało żądania tym samym schematem Zod, którego używa formularz w przeglądarce. Typ DTO jest wyprowadzany ze schematu, więc nie ma osobnej klasy DTO do utrzymania.

```ts
// packages/shared/src/schemas/claims.ts (fragment)
export const SubmitClaimSchema = z.object({
  delegationId: UuidSchema,   // wyjazd w statusie zjechal, bez wniosku
  dateStart: IsoDateSchema,   // nie wcześniej niż zgłoszony wyjazd
  dateEnd: IsoDateSchema,
  timeFrom: HhMmSchema,
  timeTo: HhMmSchema,
  mileage: MileageSchema,     // > 0, limit średniodobowy
  comment: z.string().max(2_000).optional(),
}).strict();
export type SubmitClaimDto = z.infer<typeof SubmitClaimSchema>;
```

W API schemat sprawdza `ZodValidationPipe` (błąd 400 z listą pól), a w aplikacji web ten sam schemat trafia do `useForm({ resolver: zodResolver(SubmitClaimSchema) })`. Komunikaty walidacji w formularzu i odpowiedź 400 z API pochodzą z jednej definicji.

## 2.2. Model danych

Schemat Prisma ma 28 modeli; kwoty i kilometry są typu `Decimal`, a kluczowe reguły biznesowe egzekwuje baza danych, nie tylko kod.

Główne encje: `User`, `Carrier` i jego flota (`Vehicle`, `Driver`, `Trailer`), `Delegation` (wyjazd), `Claim` (wniosek), `VehicleDailyKm` (dzienny przebieg), `WeeklyLimit` (limit i stawka na tydzień ISO), `AuditLog` i `RefreshToken`.

| Reguła biznesowa | Mechanizm w bazie |
|---|---|
| jeden wniosek na wyjazd | `Claim.delegationId @unique` |
| jeden aktywny wyjazd na ciągnik, naczepę i kierowcę | częściowe indeksy unikalne (`delegations_active_*_key`) |
| jeden limit i jedna stawka na tydzień | `WeeklyLimit @@unique([isoYear, isoWeek])` |
| jeden wpis przebiegu na pojazd i dzień | `VehicleDailyKm @@unique([vehicleId, date])` |
| zaakceptowany wniosek ma numer i datę zlecenia | ograniczenie CHECK `claim_accepted_payment_complete` |
| numer wniosku ciągły w miesiącu | `ClaimSequence` rezerwowany w transakcji |
| dziennika audytu nie da się zmienić | wyzwalacz blokujący UPDATE i DELETE (`audit_log_append_only_guard`) |

Schemat ewoluuje wyłącznie przez migracje (87 w repozytorium, tylko w przód). Przy wdrożeniu kontener API uruchamia `prisma migrate deploy`; środowisko deweloperskie startuje z pustej bazy i seeda.

## 2.3. Silnik obliczania gwarancji kilometrowej

Funkcja `calcKmGwarant` w pakiecie współdzielonym jest czysta i deterministyczna. API wywołuje ją w podglądzie (`POST /claims/preview`) i przy zapisie, więc kwota pokazana przewoźnikowi jest tą, która trafia do bazy.

$$
km_{gwar} = \sum_{t} \left( d_t \cdot L_t + s_t \cdot S_t \right), \qquad
\overline{r} = \frac{\sum_{t} km_t \cdot r_t}{\sum_{t} km_t}, \qquad
D = \max\left(0,\; km_{gwar} - P\right) \cdot \overline{r}
$$

gdzie dla tygodnia ISO $t$: $d_t$ to dni robocze (mogą być ułamkowe), $L_t$ to limit km na dzień, $s_t$ to zaliczona sobota (0 lub 1), $S_t$ to km za sobotę, $r_t$ to stawka EUR/km, $P$ to przebieg zgłoszony, a $D$ to dopłata. Stawka $\overline{r}$ wchodzi do wzoru bez zaokrąglenia, zaokrąglany jest dopiero wynik (do centa).

Reguły liczenia dni:

- niedziele nigdy; sobota tylko wtedy, gdy jej tydzień ma `kmPerSaturday > 0`, zawsze jako cały dzień;
- święta i zakazy ruchu w UE z `getEUBanDays`, Wielkanoc i Poniedziałek Wielkanocny z `calcEaster` (algorytm Meeusa/Jonesa/Butchera);
- dzień brzegowy liczony proporcją godzin (`timeFrom`, `timeTo`): start o 12:00 daje 0,5 dnia;
- korekta `hoursAdjusted` (postój, serwis) zmniejsza tylko część dni roboczych, proporcjonalnie między tygodniami z włączoną gwarancją;
- brak limitu dla tygodnia daje wartości domyślne (540 km/dzień, 0,5 EUR/km), a limit 0 oznacza świadomie wyłączoną gwarancję; okres z wyłączonym tygodniem rozlicza się według dziennej tablicy km weryfikatora, a nie przebiegu zgłoszonego;
- błędna data lub zakres odwrócony daje pusty wynik, funkcja nigdy nie rzuca wyjątku.

```ts
// packages/shared/src/domain/km-calc.ts (fragment: zaliczenie jednego dnia)
const weekday = isoWeekdayOfDayNumber(day);
if (weekday === 7) return 0;                      // niedziela: nigdy nie liczona

const date = isoFromDayNumber(day);
const banLabel = ctx.banDays.get(date);           // święto lub zakaz ruchu UE

if (weekday === 6) {
  if (acc.kmPerSaturday <= 0) return 0;           // tydzień bez gwarancji soboty
  if (banLabel !== undefined) {
    acc.excludedDays.push({ date, label: banLabel });
    return 0;
  }
  acc.saturdaysCounted = 1;
  acc.saturdayDays.push(date);
  return 1;                                       // zawsze cały dzień
}

if (banLabel !== undefined) {
  acc.excludedDays.push({ date, label: banLabel });
  return 0;
}
const fraction = fractionForDay(
  day === ctx.startDay, day === ctx.endDay, ctx.hStart, ctx.hStop);
acc.rawDays += fraction;                          // dzień brzegowy = ułamek dnia
return fraction;
```

Wynik zawiera `totalDays`, `kmGuaranteed`, `ratePerKmEffective` oraz `breakdown[]` z rozbiciem na tygodnie i listą wykluczonych dni z etykietami, którą widzi weryfikator.

**Testy.** Repozytorium nie zawiera danych produkcyjnych. Silnik pokrywa 41 ręcznie napisanych przypadków w 15 grupach (między innymi przełom lat ISO, Wielkanoc, dni ułamkowe, wyłączone tygodnie, błędne dane i niezależność od strefy czasowej).
Cały pakiet współdzielony ma 2380 przypadków testowych w 58 plikach (Vitest); API ma osobne testy jednostkowe i e2e w Jest (wyniki w rozdziale 4).

## 2.4. Uwierzytelnianie i kontrola dostępu

Logowanie hasłem jest dwuetapowe, pracownicy mogą też użyć konta Google, sesja opiera się na parze tokenów JWT, a dostęp do endpointów kontrolują uprawnienia i własność danych.

1. `POST /auth/login`: login i hasło (bcrypt). Dla istniejącego użytkownika serwis generuje 6-cyfrowy kod (`crypto.randomInt`), zapisuje go w Redis z TTL 600 s pod tokenem sesji i wysyła e-mailem. Dla nieistniejącego loginu i dla błędnego hasła odpowiedź jest taka sama: token-wabik, którego nie otworzy żaden kod, więc nie wiadomo, czy konto istnieje. Reset hasła też nie zdradza istnienia konta: odpowiada tak samo dla każdego loginu i nie pokazuje adresu e-mail.
2. `POST /auth/verify-code`: po 5 błędnych próbach sesja jest blokowana na 300 s (HTTP 423). Poprawny kod zwraca krótki access token i refresh token zapisany w tabeli `refresh_tokens` (oba w ciasteczkach `httpOnly`).
3. `POST /auth/refresh`: rotacja w transakcji. Ponowne użycie zużytego tokenu jest traktowane jako kradzież i unieważnia wszystkie sesje użytkownika.
4. `POST /auth/google`: logowanie kontem Google (tylko pracownicy, bez kodu e-mail). API sprawdza podpis i odbiorcę tokenu ID, potwierdzony adres oraz, jeśli jest skonfigurowana, domenę firmy. Konto musi wcześniej założyć administrator z tym samym adresem e-mail, a rola pochodzi z tego konta. Dla przewoźników ta droga jest zamknięta.

Guardy: `JwtAuthGuard` i `PermissionsGuard` są globalne (wyjątki oznacza `@Public()`), a `CarrierOwnershipGuard` z dekoratorem `@CarrierOwns(...)` i jego odpowiednik dla opiekuna pilnują, by przewoźnik widział tylko swoje dane, a opiekun tylko swoich przewoźników.

Rola nie jest sprawdzana bezpośrednio: wyznacza zbiór uprawnień z katalogu 55 pozycji (np. `claims.submit`, `km.verify`) w pakiecie współdzielonym. Administrator może dodać lub odebrać wybrane uprawnienia pojedynczemu użytkownikowi; w ten sposób przewoźnik otrzymuje na przykład zakładkę „Dokumenty”. Endpoint deklaruje uprawnienie dekoratorem, np. `@RequirePermission('claims.submit')`; bez deklaracji jest niedostępny dla wszystkich.

## 2.5. Atomowy dziennik audytu

Wpis audytu i zmiana danych zapisują się w jednej transakcji: powstają razem albo wcale. Wyjątkiem jest 14 tras w trybie `manualTransaction`.

Dekorator `@Audit({...})` zostawia metadane, a `AuditInterceptor` otwiera `prisma.$transaction`, wkłada klienta transakcji do `AsyncLocalStorage` (`AuditContext`) i uruchamia handler. Repozytoria używają klienta z kontekstu, więc serwisy nie wiedzą o audycie. Po sukcesie interceptor dopisuje w tej samej transakcji wiersz `audit_log` (użytkownik, rola, akcja, typ i klucz obiektu, stan przed i po w JSON, powód, adres IP). Wyjątek wycofuje obie operacje. Tryb `manualTransaction: true` służy handlerom, które wykonują operacje sieciowe (S3) lub same zarządzają transakcją; tam wpis powstaje tuż po zatwierdzeniu zmiany, w osobnym zapisie. Sekrety są usuwane z migawek przed zapisem (`audit.scrub.ts`), a panel administratora pokazuje różnicę przed/po (rys. 11).

```ts
// apps/api/src/common/audit/audit.interceptor.ts (fragment)
return this.prisma.$transaction(async (tx) => {
  return AuditContext.run({ tx, actor, ipAddress }, async () => {
    const result = await firstValueFrom(
      next.handle().pipe(defaultIfEmpty(undefined as unknown)),
    );
    await this._writeAuditRow({ config, req, result, actor, ipAddress, tx });
    return result;   // commit: dane i audyt razem albo wcale
  });
});
```

## 2.6. Workflow wyjazdu i wniosku

Oba procesy są maszynami stanów, a ich reguły egzekwuje API kodami błędów 422 ze stałymi współdzielonymi z frontendem.

![Rys. 2. Maszyny stanów wyjazdu (delegacji) i wniosku. Stany i przejścia odpowiadają typom `DelegationStatus` i `ClaimStatus` oraz akcjom kontrolerów `delegations` i `claims`.](img/rys-stany.png){width=12cm}

Wyjazd przechodzi stany `zgłoszony` (rejestracja przez przewoźnika), `gotowy` (nadanie numeru zlecenia spedycyjnego), `w trasie` i `zjechał` (oba stemplowane przez weryfikatora faktycznym czasem wyjazdu i powrotu); przewoźnik może anulować tylko wyjazd `zgłoszony`, a administrator każdy aktywny. Nowy wyjazd jest odrzucany (HTTP 409), gdy ciągnik, naczepa lub kierowca ma już inny aktywny wyjazd; pilnują tego także częściowe indeksy unikalne w bazie, więc dwa równoczesne żądania nie utworzą dwóch wyjazdów. Przy wyjeździe system zapisuje migawki warunków gwarancji, więc późniejsza zmiana dokumentów nie zmienia prawa do wniosku.

Reguły wniosku:

- wniosek tylko dla wyjazdu w stanie `zjechał` i tylko jeden na wyjazd; w chwili wyjazdu pojazd musiał być objęty porozumieniem i mieć urządzenie GPS, a wyjazd musiał być zgłoszony z wymaganym wyprzedzeniem (domyślnie 48 h);
- `dateStart` nie wcześniej niż zgłoszony wyjazd (`CLAIM_DATE_BEFORE_DEPARTURE`); termin złożenia (7 dni) liczony od faktycznego powrotu zapisanego przez weryfikatora, nie od daty wpisanej przez przewoźnika; okres musi obejmować co najmniej 10 dni roboczych (wliczając zaliczone soboty), a kolejny wniosek na ten sam pojazd jest możliwy po 6 dniach;
- zapis weryfikacji z dopłatą powyżej progu przenosi wniosek automatycznie do `OCZEKUJE_NA_AUTORYZACJE` i wysyła e-mail do osoby decyzyjnej; decyzja jest zablokowana (`CLAIM_AUTHORIZATION_REQUIRED`) do wgrania zrzutu ekranu potwierdzenia, a korekta poniżej progu zdejmuje blokadę;
- reklamacja: jedna na zawsze, tylko na wniosek rozpatrzony, w 48 h od decyzji, wyłącznie o kwotę i uzasadnienie; po decyzji o reklamacji wniosek wraca do statusu sprzed niej, a wynik zapisuje `reklamacjaResolution` (`UZNANA` lub `ODRZUCONA`).

Próg autoryzacji zależy od liczby dni w trasie: 300 EUR poniżej 16 dni, 500 EUR od 16, 800 EUR od 31 i 1000 EUR od 61 dni (`getAuthThreshold` w pakiecie współdzielonym).

Maksymalna kwota reklamacji to niepokryta reszta żądania: kwota wnioskowana minus przyznana, a po odrzuceniu cała kwota wnioskowana (`getReklamacjaEligibility`, wspólna dla API i formularza).

## 2.7. Zadania w tle i e-mail

Cała komunikacja wychodząca przechodzi przez kolejkę BullMQ, a szablony wiadomości są komponentami React.

- 26 szablonów React Email ze wspólnym `MailLayout` i kolorem zależnym od statusu wniosku.
- Wysyłka przez Gmail API (Nodemailer) z wątkowaniem: wiadomości o jednym wniosku trafiają do jednego wątku; w środowisku deweloperskim odbiorcą jest Mailhog (SMTP). Nieudana wysyłka jest ponawiana i nie blokuje odpowiedzi HTTP.
- Osiem zadań cyklicznych (`@Cron`): digest SLA weryfikacji, raport tygodniowy, watchdog gwarancji (pojazdy bez wyjazdu), alert o usunięciu pojazdu, alert o wygasających dokumentach, alert o niskim przebiegu, anulowanie niezrealizowanych zgłoszeń wyjazdu i czyszczenie wygasłych tokenów.
- Dzienne przebiegi weryfikator importuje z raportu systemu GPS (`.xlsx`, jeden dzień). Po podglądzie i zatwierdzeniu dane zapisują się w jednej transakcji z wpisem audytu (rys. 12).

# 3. Zrzuty ekranu, wizualizacje

Zrzuty pochodzą z uruchomionej lokalnie wersji z 28.12.2026 (dane testowe, przeglądarka 1440×900, motyw jasny, język polski). Rysunki 3–9 odpowiadają cyklowi życia wniosku, a 10–12 pokazują panel administratora i import przebiegów.

![Rys. 3. Logowanie dwuetapowe: formularz loginu i hasła (po lewej) oraz ekran wpisywania 6-cyfrowego kodu wysłanego e-mailem (po prawej). Adres odbiorcy jest maskowany, kod ważny 10 minut.](img/rys-03-logowanie.png){width=12cm}

![Rys. 4. Panel przewoźnika: rejestracja nowego wyjazdu. Listy ciągnika, kierowcy i naczepy zawierają tylko flotę zalogowanego przewoźnika; kody pocztowe są walidowane per kraj przez schemat Zod z pakietu `shared`.](img/rys-04-nowy-wyjazd.png){width=12cm}

![Rys. 5. Panel weryfikatora: tygodniowa tablica dziennych przebiegów ciągników. Zielone komórki to dni z przebiegiem, pomarańczowe to dni poniżej progu km; dzień bieżący i przyszłe są zablokowane. Dane zasilają późniejszą weryfikację wniosku.](img/rys-05-tablica-km.png){width=12cm}

![Rys. 6. Panel przewoźnika: nowy wniosek o gwarancję z podglądem obliczenia na żywo. Po wyborze zakończonego wyjazdu, okresu, godzin i przebiegu API zwraca km gwarantowane, różnicę, stawkę i dopłatę wraz z rozbiciem na tygodnie i dni brzegowe.](img/rys-06-nowy-wniosek.png){width=12cm}

![Rys. 7. Modal weryfikacji wniosku: dane wyjazdu i wniosku, dopłata wyliczona automatycznie oraz ostrzeżenie, że po zapisaniu weryfikacji kwota przekroczy próg autoryzacji.](img/rys-07-weryfikacja.png){width=12cm}

![Rys. 8. Wniosek w stanie „Czeka na autoryzację”: dane weryfikacji są zablokowane do czasu wgrania potwierdzenia osoby decyzyjnej; widoczny stempel weryfikacji.](img/rys-08-autoryzacja.png){width=12cm}

![Rys. 9. Widok wniosku po stronie przewoźnika po uznanej reklamacji: historia wniosku z kwotami na każdym etapie oraz suma zatwierdzona.](img/rys-09-reklamacja.png){width=12cm}

![Rys. 10. Dashboard administratora: liczniki statusów, trend miesięczny liczby wniosków i sumy dopłat, rozkład statusów oraz ostatnia aktywność użytkowników.](img/rys-10-dashboard.png){width=12cm}

![Rys. 11. Dziennik audytu: wpis `updateClaim` z użytkownikiem, akcją, adresem IP oraz stanem obiektu przed i po zmianie (JSON) zapisanym w tej samej transakcji co zmiana.](img/rys-11-audyt.png){width=12cm}

![Rys. 12. Import dziennych przebiegów z raportu systemu GPS: podgląd przed zapisem, dopasowanie po numerze urządzenia GPS i pojazdy jeżdżące poza zgłoszonym wyjazdem.](img/rys-12-import-gps.png){width=12cm}

# 4. Wnioski i perspektywy rozwoju

Cel projektu został zrealizowany w zakresie funkcjonalnym: wersja opisana w pracy obsługuje pełny cykl wniosku od rejestracji wyjazdu do decyzji o reklamacji i działa na serwerze testowym, na danych testowych. Stopień realizacji celów szczegółowych z rozdziału 1:

- prowadzenie przewoźnika od zgłoszenia wyjazdu po reklamację: zrealizowane (panele przewoźnika, weryfikatora i pracownika, maszyny stanów z rozdziału 2.6);
- jeden silnik obliczeniowy współdzielony przez backend i frontend: zrealizowane (`packages/shared`, 41 przypadków testowych silnika);
- osiem ról z macierzą uprawnień: zrealizowane (katalog uprawnień z wyjątkami per użytkownik, guardy własności danych, osobne panele);
- atomowy dziennik audytu: zrealizowane (interceptor transakcyjny, podgląd różnic w panelu administratora);
- logowanie dwuskładnikowe i JWT: zrealizowane (kod e-mail, blokady, rotacja refresh tokenów; dodatkowo logowanie Google dla pracowników);
- kontenery, CI/CD i jeden VPS: zrealizowane na serwerze testowym (GitHub Actions, wdrożenie przez SSH, Caddy).

**Wyniki testów** (uruchomione 28.12.2026, Node 20, PostgreSQL 16 i Redis 7 w Dockerze):

| Zestaw | Narzędzie | Pliki | Testy | Wynik |
|---|---|---|---|---|
| api, testy jednostkowe i bazodanowe | Jest 29 | 250 | 5829 | 5829 zaliczonych |
| shared (logika domenowa, schematy) | Vitest 2 | 58 | 2380 | 2380 zaliczonych |
| web (komponenty, reguły formularzy) | Vitest 2 | 214 | 4870 | 4870 zaliczonych |
| api, e2e na prawdziwym Postgresie i Redisie | Jest 29 | 2 | 11 | 11 zaliczonych |

**Ograniczenia:** wersja opisana w pracy działa tylko na serwerze testowym, bez kopii zapasowych i monitoringu; poczta trafia tam do skrzynki testowej (Mailhog); przebiegi GPS trafiają do systemu przez plik z raportem, a nie przez bezpośrednie połączenie; nie ma importu zleceń z systemu TMS, więc przebieg wniosku deklaruje przewoźnik, a weryfikator porównuje go z tablicą km.

**Perspektywy rozwoju.** W planach pozostają: monitoring dostępności i kopie zapasowe serwera, bezpośrednia integracja z telematyką GPS zamiast importu pliku, import zleceń i przebiegów z systemu TMS oraz kolejne języki interfejsu.

# 5. Bibliografia/źródła

1. Repozytorium projektu myfleet (stan z 28.12.2026): https://github.com/Sainettt/myfleet
2. NestJS: https://docs.nestjs.com
3. Prisma: https://www.prisma.io/docs
4. PostgreSQL 16: https://www.postgresql.org/docs/16/
5. Next.js: https://nextjs.org/docs
6. React: https://react.dev/reference/react
7. Tailwind CSS: https://tailwindcss.com/docs
8. shadcn/ui: https://ui.shadcn.com/docs
9. TanStack Query: https://tanstack.com/query/latest/docs
10. React Hook Form: https://react-hook-form.com
11. Zod: https://zod.dev
12. BullMQ: https://docs.bullmq.io
13. Redis: https://redis.io/docs/latest/
14. next-intl: https://next-intl.dev/docs
15. React Email: https://react.email/docs
16. Caddy: https://caddyserver.com/docs/
17. Docker: https://docs.docker.com
18. GitHub Actions: https://docs.github.com/en/actions
19. Jest: https://jestjs.io/docs/getting-started
20. Vitest: https://vitest.dev/guide/
21. Chrome DevTools Protocol (zrzuty ekranu w rozdziale 3): https://chromedevtools.github.io/devtools-protocol/
22. Algorytm wyznaczania daty Wielkanocy (Computus): https://en.wikipedia.org/wiki/Date_of_Easter

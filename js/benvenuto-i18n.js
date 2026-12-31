/* =========================================================
   TESTI DELLA PAGINA DI BENVENUTO (benvenuto.html) in italiano, francese e inglese.

   - Ogni chiave corrisponde a un elemento con data-i18n="chiave" in benvenuto.html
     (oppure viene usata da js/benvenuto.js).
   - Una chiave nuova va aggiunta in TUTTE e tre le lingue.
   - {names} viene sostituito con i nomi dell'invito ("Giulia e Marco").
   ========================================================= */

window.WELCOME_TRANSLATIONS = {
  it: {
    codeLabel: "Il vostro codice personale",
    codeHelp: "Lo trovate nell'invito che vi abbiamo mandato.",
    enterBtn: "Entra",
    codeChecking: "Verifica in corso…",
    slowWait: "Un attimo, ci vuole qualche secondo…",
    backTitle: "Bentornati, {names}!",
    notYou: "Non siete voi? Usate un altro codice",
    and: "e",
    demoNote: "Codici di prova:",
    provaBanner: "Modalità di prova: le risposte non vengono salvate nel foglio.",
    provaExit: "Esci dalla prova",

    errCodeEmpty: "Inserite il codice.",
    errCodeWrong: "Non troviamo questo codice. Controllate l'invito e riprovate.",
    errBusy: "Troppi tentativi. Riprovate tra qualche minuto.",
    errNetwork: "Problema di connessione. Riprovate tra poco.",

    footer: "Con amore, Alice & Max",
    credits: "Realizzato da Alice e Max con l'aiuto di Claude",
    sourceLink: "Il codice su GitHub"
  },

  fr: {
    codeLabel: "Votre code personnel",
    codeHelp: "Vous le trouverez dans l'invitation que nous vous avons envoyée.",
    enterBtn: "Entrer",
    codeChecking: "Vérification…",
    slowWait: "Un instant, cela peut prendre quelques secondes…",
    backTitle: "Bon retour, {names} !",
    notYou: "Ce n'est pas vous ? Utilisez un autre code",
    and: "et",
    demoNote: "Codes de test :",
    provaBanner: "Mode test : les réponses ne sont pas enregistrées.",
    provaExit: "Quitter le mode test",

    errCodeEmpty: "Saisissez le code.",
    errCodeWrong: "Nous ne trouvons pas ce code. Vérifiez votre invitation et réessayez.",
    errBusy: "Trop de tentatives. Réessayez dans quelques minutes.",
    errNetwork: "Problème de connexion. Réessayez dans un instant.",

    footer: "Avec amour, Alice & Max",
    credits: "Réalisé par Alice et Max avec l'aide de Claude",
    sourceLink: "Le code sur GitHub"
  },

  en: {
    codeLabel: "Your personal code",
    codeHelp: "You'll find it in the invitation we sent you.",
    enterBtn: "Enter",
    codeChecking: "Checking…",
    slowWait: "Just a moment, this can take a few seconds…",
    backTitle: "Welcome back, {names}!",
    notYou: "Not you? Use another code",
    and: "and",
    demoNote: "Test codes:",
    provaBanner: "Test mode: answers are not saved.",
    provaExit: "Leave test mode",

    errCodeEmpty: "Please enter your code.",
    errCodeWrong: "We can't find this code. Please check your invitation and try again.",
    errBusy: "Too many attempts. Please try again in a few minutes.",
    errNetwork: "Connection problem. Please try again shortly.",

    footer: "With love, Alice & Max",
    credits: "Made by Alice and Max with help from Claude",
    sourceLink: "The code on GitHub"
  }
};

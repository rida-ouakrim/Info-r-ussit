import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import API from '../services/api';
import { useAuth } from '../context/AuthContext';
import MarkdownViewer from '../components/MarkdownViewer';
import ReferenceTextModal, { hasReferenceText } from '../components/ReferenceTextModal';
import ArabicKeyboard from '../components/ArabicKeyboard';
import {
  FileText, Play, SkipForward, ChevronLeft, ChevronRight,
  Pause, Star, CheckCircle2, AlertCircle, RefreshCw, Trophy,
  Save, History, Trash2, Clock, Check, Eye, Bot, Sparkles, Send, X, MessageSquare,
  GraduationCap, Building2, BookOpen, Book, Code2, Brain, Languages, Keyboard,
  Highlighter, Eraser, NotebookPen
} from 'lucide-react';

const examQuestionsCache = new Map();

const Exams = () => {
  const { user } = useAuth();
  const isAdmin = Boolean(user?.is_staff || user?.is_superuser);
  const [adminCategoryView, setAdminCategoryView] = useState('CRMEF'); // 'CRMEF' or 'CONCOURS_ETAT'

  const isStateConcours = isAdmin
    ? adminCategoryView === 'CONCOURS_ETAT'
    : Boolean(user?.target_exam && !user.target_exam.toLowerCase().includes('crmef'));

  const [availableYears] = useState([2025, 2024, 2023, 2022, 2021, 2020, 2019, 2018]);
  const [selectedYear, setSelectedYear] = useState(isStateConcours ? 2001 : 2025);
  const [mode, setMode] = useState('Entraînement');
  const [activeTab, setActiveTab] = useState('new'); // 'new' or 'saved'

  const [selectedDomainFilter, setSelectedDomainFilter] = useState('SPECIALITE'); // 'SPECIALITE', 'DIDACTIQUE', 'SCIENCES_EDU'
  const [selectedLangFilter, setSelectedLangFilter] = useState('ALL'); // 'ALL', 'fr', 'ar' - for bilingual exams

  const YEAR_MAP = {
    SPECIALITE: [2025, 2024, 2023, 2022, 2021, 2020, 2019, 2018],
    DIDACTIQUE: [2025, 2024, 2023, 2022, 2021, 2020, 2019, 2018],
    SCIENCES_EDU: [2025, 2024, 2023, 2022]
  };

  const activeYears = YEAR_MAP[selectedDomainFilter] || [2025, 2024, 2023, 2022, 2021, 2020, 2019, 2018];

  useEffect(() => {
    if (!isStateConcours && selectedDomainFilter && selectedYear !== 'MIX' && !activeYears.includes(selectedYear)) {
      setSelectedYear(activeYears[0] || 2025);
    }
  }, [selectedDomainFilter, activeYears, selectedYear, isStateConcours]);

  // Interactive Question AI Chatbot state
  const [chatModalOpen, setChatModalOpen] = useState(false);
  const [chatQuestion, setChatQuestion] = useState(null);
  const [chatAttempt, setChatAttempt] = useState(null);
  const [chatMessages, setChatMessages] = useState([]);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [showArabicKeyboard, setShowArabicKeyboard] = useState(false);

  // Interactive Course Revision Modal state (Mode Entraînement)
  const [courseModalOpen, setCourseModalOpen] = useState(false);
  const [courseModalTab, setCourseModalTab] = useState('content'); // 'content', 'examples', 'astuces', 'video'
  const [courseModalLang, setCourseModalLang] = useState('fr');
  const [showTextModal, setShowTextModal] = useState(false);

  // Active Quiz State
  const [quizActive, setQuizActive] = useState(false);
  const [questions, setQuestions] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [quizAttempts, setQuizAttempts] = useState({}); // question_id -> { choice, is_correct, details }
  const [quizScore, setQuizScore] = useState(0);
  const [examSubmitted, setExamSubmitted] = useState(false);
  const [currentSessionId, setCurrentSessionId] = useState(null);
  const [timeLeftSeconds, setTimeLeftSeconds] = useState(0);
  const [reviewFilter, setReviewFilter] = useState('all'); // 'all', 'wrong', 'correct', 'blank'

  // User identification key for strictly isolated highlights, notes & progress
  const userKey = user?.id ? `u_${user.id}` : (user?.email ? `u_${user.email.replace(/[^a-zA-Z0-9]/g, '_')}` : 'u_guest');

  // Question Personal Notes State (Mode Entraînement / Exam Question Notes)
  const [questionNotes, setQuestionNotes] = useState({});
  const [activeNoteOpen, setActiveNoteOpen] = useState(false);
  const [activeNoteText, setActiveNoteText] = useState('');

  useEffect(() => {
    try {
      const savedNotes = localStorage.getItem(`user_question_notes_${userKey}`);
      if (savedNotes) {
        setQuestionNotes(JSON.parse(savedNotes));
      } else {
        setQuestionNotes({});
      }
    } catch (e) {
      setQuestionNotes({});
    }
  }, [userKey]);

  const currentQ = questions[currentIndex] || null;

  // Sync activeNoteText whenever currentQ changes
  useEffect(() => {
    if (currentQ && currentQ.id) {
      const existing = questionNotes[currentQ.id];
      setActiveNoteText(existing?.text || '');
    } else {
      setActiveNoteText('');
    }
  }, [currentQ?.id, questionNotes]);

  const saveQuestionNote = (questionId, text) => {
    if (!questionId) return;
    const trimmed = (text || '').trim();
    setQuestionNotes(prev => {
      let updated;
      if (!trimmed) {
        updated = { ...prev };
        delete updated[questionId];
      } else {
        updated = {
          ...prev,
          [questionId]: {
            text: trimmed,
            updatedAt: new Date().toISOString()
          }
        };
      }
      try {
        localStorage.setItem(`user_question_notes_${userKey}`, JSON.stringify(updated));
      } catch (e) { }
      return updated;
    });
    setActiveNoteOpen(false);
    showToast(trimmed ? "Note personnelle enregistrée avec succès !" : "Note supprimée.");
  };

  const deleteQuestionNote = (questionId) => {
    saveQuestionNote(questionId, '');
    setActiveNoteText('');
    setActiveNoteOpen(false);
  };

  // Highlights state & selection handlers inside lesson modal
  const [highlightsMap, setHighlightsMap] = useState({});
  const [highlightToolbar, setHighlightToolbar] = useState(null); // { x, y, text, lineIdx }
  const modalContentRef = useRef(null);

  const HIGHLIGHT_COLORS = [
    { id: 'yellow', label: 'Jaune', bg: '#fef08a', text: '#78350f' },
    { id: 'green', label: 'Vert', bg: '#bbf7d0', text: '#14532d' },
    { id: 'blue', label: 'Bleu', bg: '#bae6fd', text: '#0c4a6e' },
    { id: 'pink', label: 'Rose', bg: '#fbcfe8', text: '#831843' },
    { id: 'orange', label: 'Orange', bg: '#fed7aa', text: '#7c2d12' },
  ];

  useEffect(() => {
    try {
      const savedHl = localStorage.getItem(`course_highlights_${userKey}`);
      if (savedHl) {
        const parsed = JSON.parse(savedHl);
        const cleanedMap = {};
        for (const [k, list] of Object.entries(parsed)) {
          if (Array.isArray(list)) {
            cleanedMap[k] = list.filter(h => h && typeof h.text === 'string' && h.text.trim().length >= 2 && h.text.trim().length <= 150);
          }
        }
        setHighlightsMap(cleanedMap);
      } else {
        setHighlightsMap({});
      }
    } catch (e) { setHighlightsMap({}); }
  }, [userKey]);

  const saveHighlights = useCallback((key, list) => {
    setHighlightsMap(prev => {
      const updated = { ...prev, [key]: list };
      try { localStorage.setItem(`course_highlights_${userKey}`, JSON.stringify(updated)); } catch (e) { }
      return updated;
    });
  }, [userKey]);

  const currentHighlightKey = useMemo(() => {
    if (!currentQ) return '';
    const courseId = currentQ.course_id || currentQ.course;
    if (courseId) return `${userKey}_hl_course_${courseId}`;
    if (currentQ.subdomain_code) return `${userKey}_hl_sub_${currentQ.subdomain_code}`;
    return `${userKey}_hl_q_${currentQ.id}`;
  }, [currentQ, userKey]);

  const currentHighlights = useMemo(() => {
    return highlightsMap[currentHighlightKey] || [];
  }, [highlightsMap, currentHighlightKey]);

  const handleTextSelection = useCallback(() => {
    if (!courseModalOpen) { setHighlightToolbar(null); return; }
    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0) return;
    const rawText = selection.toString();
    const text = rawText.replace(/\s+/g, ' ').trim();
    if (!text || text.length < 2) { setHighlightToolbar(null); return; }

    const container = modalContentRef.current;
    if (!container || !container.contains(selection.anchorNode)) {
      setHighlightToolbar(null);
      return;
    }

    let node = selection.anchorNode;
    if (node.nodeType === Node.TEXT_NODE) node = node.parentElement;
    const lineEl = node ? node.closest('[data-line-idx]') : null;
    const lineIdx = lineEl ? parseInt(lineEl.getAttribute('data-line-idx'), 10) : null;

    const range = selection.getRangeAt(0);
    const rect = range.getBoundingClientRect();

    const isMobile = window.innerWidth < 640 || ('ontouchstart' in window && window.innerWidth < 768);
    if (isMobile) {
      setHighlightToolbar({ x: window.innerWidth / 2, y: 0, text, lineIdx, isMobile: true });
    } else {
      const clampedX = Math.max(170, Math.min(window.innerWidth - 170, rect.left + rect.width / 2));
      const clampedY = rect.top < 70 ? rect.bottom + 45 : rect.top - 8;
      setHighlightToolbar({ x: clampedX, y: clampedY, text, lineIdx, isMobile: false });
    }
  }, [courseModalOpen]);

  useEffect(() => {
    let timeoutId = null;
    const onSelectionChange = () => {
      if (timeoutId) clearTimeout(timeoutId);
      timeoutId = setTimeout(() => {
        handleTextSelection();
      }, 150);
    };

    document.addEventListener('mouseup', handleTextSelection);
    document.addEventListener('touchend', onSelectionChange);
    document.addEventListener('selectionchange', onSelectionChange);
    return () => {
      if (timeoutId) clearTimeout(timeoutId);
      document.removeEventListener('mouseup', handleTextSelection);
      document.removeEventListener('touchend', onSelectionChange);
      document.removeEventListener('selectionchange', onSelectionChange);
    };
  }, [handleTextSelection]);

  const stripArabicDiacritics = (str) => {
    if (!str) return '';
    return str.replace(/[\u064B-\u065F\u0640]/g, '');
  };

  const normalizeForMatch = (str) => {
    if (!str) return '';
    return stripArabicDiacritics(str).trim().toLowerCase().replace(/\s+/g, ' ');
  };

  const removeHighlightForText = useCallback(() => {
    if (!highlightToolbar || !currentHighlightKey) return;
    const { text } = highlightToolbar;
    const normT = normalizeForMatch(text);

    const filtered = currentHighlights.filter(h => {
      const normH = normalizeForMatch(h.text);
      if (normH && normT && (normH === normT || normH.includes(normT) || normT.includes(normH))) {
        return false;
      }
      return true;
    });

    saveHighlights(currentHighlightKey, filtered);
    setHighlightToolbar(null);
    window.getSelection()?.removeAllRanges();
  }, [highlightToolbar, currentHighlightKey, currentHighlights, saveHighlights]);  const resolveQuestionCourse = (question) => {
    if (!question) return { title: '', content: '' };

    // 1. TOP PRIORITY: If question has an explicit course linked in DB, use it directly!
    if (question.course_title && question.course_title.trim() !== '') {
      return {
        title: question.course_title,
        content: question.course_content || question.explanation || "Contenu du cours associé à ce sous-domaine."
      };
    }

    const qText = (question.question_text || '').toLowerCase();
    const expText = (question.explanation || '').toLowerCase();
    const rawText = `${qText} ${expText}`;
    // Normalize accents so "tri à bulles" becomes "tri a bulles"
    const fullText = rawText.normalize('NFD').replace(/[\u0300-\u036f]/g, '');

    // 1. Algorithmes de Tri et Recherche (Tri à bulles, Tri par sélection, Dichotomie, etc.)
    if (fullText.includes('tri') || fullText.includes('bulles') || fullText.includes('bulle') || fullText.includes('quicksort') || fullText.includes('mergesort') || fullText.includes('dichotomiq') || fullText.includes('dichotomie') || fullText.includes('recherche sequentielle')) {
      return {
        title: "11. Algorithmes de Tri et Recherche (Tri Bulle, Sélection, Insertion, Rapide, Fusion)",
        content: "## Algorithmes de Tri et Recherche\n\n### 1. Recherche Dichotomique (Binary Search)\n- **Condition obligatoire :** Le tableau doit être **strictement trié**.\n- **Complexité :** $O(\\log N)$.\n\n### 2. Tri à Bulles (Bubble Sort)\n- **Complexité :** $O(N^2)$.\n\n### 3. Tri Rapide (QuickSort) & Tri Fusion (MergeSort)\n- **Complexité moyenne :** $O(N \\log N)$."
      };
    }

    // 2. Fichiers texte et séquentiels (Ouvrir, Fermer, Fin_Fichier, LireFichier)
    if (fullText.includes('fichier') || fullText.includes('fin_fichier') || fullText.includes('finfichier') || fullText.includes('lirefichier') || fullText.includes('ouvrir(') || fullText.includes('fermer(')) {
      return {
        title: "10. Structures de données statiques et dynamiques (Piles, Files, Listes, Enregistrements & Fichiers)",
        content: "## Les Fichiers Texte & Fichiers Séquentiels\n\nUn **fichier** permet d'assurer la **persistance** des données en mémoire secondaire (disque).\n\n### Syntaxe et Fonctions usuelles en Pseudocode :\n```alg\nVARIABLES :\n  f : Fichier Texte\n  ligne : Chaîne\n\nDÉBUT\n  Ouvrir(f, \"r\") // Mode lecture (\"r\" = read, \"w\" = write, \"a\" = append)\n  Tant que NON Fin_Fichier(f) Faire\n    Lire(f, ligne)\n  FIN TantQue\n  Fermer(f)\nFIN\n```\n\n### Points clés pour les concours :\n1. **`Ouvrir(f, mode)` :** Initialise l'accès au fichier. Le pointeur de fichier est placé au début.\n2. **`Fin_Fichier(f)` (ou `EOF`) :** Fonction booléenne qui retourne `Vrai` si la fin du fichier est atteinte.\n3. **Sécurité :** La boucle `TantQue NON Fin_Fichier(f)` garantit qu'aucune lecture n'est tentée après la fin du fichier, évitant ainsi une erreur d'accès mémoire."
      };
    }

    // 3. Enregistrements (Structures / Records)
    if (fullText.includes('enregistrement') || fullText.includes('finenregistrement') || fullText.includes('struct ') || fullText.includes('champs') || fullText.includes('enregistrement ')) {
      return {
        title: "10. Structures de données statiques et dynamiques (Piles, Files, Listes, Enregistrements & Fichiers)",
        content: "## Les Enregistrements (Structures / Records)\n\nUn **enregistrement** (ou `struct`) est une structure de données hétérogène qui regroupe plusieurs variables appelées **champs**, pouvant être de types différents.\n\n### Syntaxe en Pseudocode :\n```alg\nENREGISTREMENT Etudiant\n  nom: Chaîne\n  age: Entier\n  notes: Tableau[1..4] de Réel\nFINENREGISTREMENT\n\nVar e: Etudiant\n```\n\n### Accès aux champs :\nL'accès à un champ d'un enregistrement se fait avec l'opérateur point `.` :\n`e.nom <- 'Karim'`\n`e.notes[1] <- 15.5`\n\n- **Mémoire :** Les champs sont stockés de manière contiguë en mémoire.\n- **Tableau d'enregistrements :** Un tableau peut contenir des éléments de type enregistrement (ex: `Tableau[1..100] de Etudiant`)."
      };
    }

    // 4. Piles, Files et Listes Chaînées
    if (fullText.includes('pile') || fullText.includes('piles') || fullText.includes('file ') || fullText.includes('files') || fullText.includes('liste chainee') || fullText.includes('listes chainees') || fullText.includes('empiler') || fullText.includes('depiler') || fullText.includes('pointeur')) {
      return {
        title: "10. Structures de données statiques et dynamiques (Piles, Files, Listes, Enregistrements & Fichiers)",
        content: "## Piles, Files et Listes Chaînées\n\n### 1. Pile (LIFO - Last In First Out)\n- Le dernier élément inséré est le premier retiré.\n- Opérations : `Empiler` (Push), `Dépiler` (Pop), `Sommet`.\n\n### 2. File (FIFO - First In First Out)\n- Le premier élément inséré est le premier retiré.\n- Opérations : `Enfiler` (Enqueue), `Défiler` (Dequeue).\n\n### 3. Liste Chaînée (Maillons & Pointeurs)\n- Chaque maillon contient une **valeur** et un **pointeur suivant** vers le maillon suivant."
      };
    }

    // 5. Arbres Binaires et ABR
    if (fullText.includes('arbre') || fullText.includes('arbres') || fullText.includes('abr') || fullText.includes('racine') || fullText.includes('feuille') || fullText.includes('parcours infixe') || fullText.includes('parcours prefixe')) {
      return {
        title: "13. Arbres binaires et Arbres binaires de recherche (ABR)",
        content: "## Arbres Binaires et ABR\n\n- **Arbre Binaire :** Chaque nœud possède au plus 2 fils (gauche et droit).\n- **Arbre Binaire de Recherche (ABR) :** Pour tout nœud $N$, toutes les clés du sous-arbre gauche sont $< N.clé$, et toutes les clés du sous-arbre droit sont $> N.clé$.\n- **Parcours :** \n  - **Infixe (GRD) :** Visite le sous-arbre gauche, la racine, puis le droit. Produit la liste triée pour un ABR !\n  - **Préfixe (RGD) :** Racine, Gauche, Droit.\n  - **Postfixe (GDR) :** Gauche, Droit, Racine."
      };
    }

    // 6. Graphes
    if (fullText.includes('graphe') || fullText.includes('sommet') || fullText.includes('arete') || fullText.includes('dfs') || fullText.includes('bfs') || fullText.includes('dijkstra')) {
      return {
        title: "14. Graphes : Représentation et parcours (DFS, BFS)",
        content: "## Graphes & Parcours\n\n- **Représentations :** Matrice d'adjacence $M[i][j]$ ou Liste d'adjacence.\n- **Parcours en profondeur (DFS) :** Utilise une **pile** ou la récursivité.\n- **Parcours en largeur (BFS) :** Utilise une **file**.\n- **Algorithme de Dijkstra :** Calcule les plus courts chemins depuis un sommet source dans un graphe à poids positifs."
      };
    }

    // 7. Récursivité
    if (fullText.includes('recursif') || fullText.includes('recursive') || fullText.includes('recursivite') || fullText.includes('cas de base') || fullText.includes('hanoi')) {
      return {
        title: "12. Récursivité et approche Diviser pour régner",
        content: "## Récursivité\n\nUn algorithme récursif est une fonction qui s'appelle elle-même.\n\n### Les 2 règles d'or :\n1. **Le cas de base (Condition d'arrêt) :** Arrête les appels récursifs pour éviter une pile d'exécution infinie (Stack Overflow).\n2. **L'étape récursive :** Réduit le problème vers le cas de base."
      };
    }

    // 8. Complexité des algorithmes (Notations O)
    if (fullText.includes('complexite') || fullText.includes('o(n)') || fullText.includes('o(log n)') || fullText.includes('o(n^2)') || fullText.includes('o(1)') || fullText.includes('pire des cas')) {
      return {
        title: "09. Complexité des algorithmes (Notations O)",
        content: "## Complexité Algorithmique (Big-O)\n\n- **$O(1)$ :** Temps constant (accès direct par indice dans un tableau).\n- **$O(\\log N)$ :** Logarithmique (Recherche dichotomique, ABR équilibré).\n- **$O(N)$ :** Linéaire (Recherche séquentielle, parcours de tableau).\n- **$O(N \\log N)$ :** Quasi-linéaire (Tri Fusion, Tri Rapide moyen).\n- **$O(N^2)$ :** Quadratique (Tri à bulles, tri par sélection, boucles imbriquées)."
      };
    }

    // 9. Chaînes de Caractères
    if (fullText.includes('chaine') || fullText.includes('substring') || fullText.includes('concatener') || fullText.includes('caractere')) {
      return {
        title: "07. Chaînes de Caractères et Manipulations",
        content: "## Chaînes de Caractères\n\nUne **chaîne de caractères** est un tableau de caractères terminé par un caractère de fin (ex: `\\0` en C).\n\n### Fonctions classiques :\n- `Longueur(ch)` / `len(ch)` : Renvoie le nombre de caractères.\n- `SousChaine(ch, pos, lg)` : Extrait une partie de la chaîne."
      };
    }

    // 10. Tableaux à 1D et 2D (Vecteurs et Matrices)
    if (fullText.includes('tableau') || fullText.includes('matrice') || fullText.includes('vecteur')) {
      return {
        title: "06. Les Tableaux à 1D et 2D (Vecteurs et Matrices)",
        content: "## Les Tableaux et Matrices (1D & 2D)\n\nUn **tableau** est une structure de données homogène regroupant des éléments de même type accessible par leur **indice** (index).\n\n### Synthèse :\n- **Tableau 1D (Vecteur) :** `Var T: Tableau[1..N] de Entier`\n- **Tableau 2D (Matrice) :** `Var M: Tableau[1..L, 1..C] de Réel`\n- Accès direct en $O(1)$ à n'importe quel élément par son indice `T[i]`."
      };
    }

    // 11. Procédures et Fonctions
    if (fullText.includes('fonction') || fullText.includes('procedure') || fullText.includes('retourner')) {
      return {
        title: "08. Procédures et Fonctions (Sous-programmes & Modularité)",
        content: "## Fonctions et Procédures\n\n- **Fonction :** Renvoyer une valeur unique avec `Retourner`.\n- **Procédure :** Ne renvoie pas de valeur directe.\n- **Passage par valeur :** Transmet une copie (la variable initiale reste intacte).\n- **Passage par référence (var) :** Transmet l'adresse mémoire (les modifications impactent la variable initiale)."
      };
    }

    // 12. Structures Itératives et Boucles
    if (fullText.includes('tantque') || fullText.includes('tant que') || fullText.includes('pour i') || fullText.includes('repeter') || fullText.includes('boucle')) {
      return {
        title: "05. Structures Itératives et Boucles (TantQue, Pour, Répéter)",
        content: "## Les Structures Répétitives (Boucles)\n\n### 1. Boucle Pour (Nombre d'itérations connu à l'avance)\n`Pour i de 1 à N faire ... FinPour`\n\n### 2. Boucle Tant Que (Condition évaluée avant d'exécuter)\n`TantQue condition faire ... FinTantQue`\n\n### 3. Boucle Répéter...Jusqu'à (Condition évaluée après au moins 1 exécution)\n`Répéter ... Jusqu'à condition`"
      };
    }

    // 13. Structures Conditionnelles
    if (fullText.includes('si ') || fullText.includes('sinon') || fullText.includes('finsi') || fullText.includes('selon ')) {
      return {
        title: "04. Structures Conditionnelles (Si...Alors...Sinon, Selon)",
        content: "## Structures Conditionnelles\n\n- **Si ... Alors ... Sinon ... FinSi**\n- **Selon (Choix multiple)**"
      };
    }

    // Default fallback: preserve DB course_title if provided and not generic
    const rawTitle = question.course_title || question.subdomain_name || "01. Introduction à l'Algorithmique et Notions de Base";
    const rawContent = question.course_content || question.explanation || "Contenu du cours associé à ce sous-domaine.";

    return {
      title: rawTitle,
      content: rawContent
    };
  };

  const applyHighlight = useCallback((colorId) => {
    if (!highlightToolbar || !currentHighlightKey) return;
    const { text, lineIdx } = highlightToolbar;
    if (!text) return;

    const normT = normalizeForMatch(text);

    const filtered = currentHighlights.filter(h => {
      if (h.lineIdx === lineIdx) {
        const normH = normalizeForMatch(h.text);
        if (normH && normT && (normH === normT || normH.includes(normT) || normT.includes(normH))) {
          return false;
        }
      }
      return true;
    });

    const newEntry = { id: Date.now(), lineIdx, text, colorId };
    saveHighlights(currentHighlightKey, [...filtered, newEntry]);
    setHighlightToolbar(null);
    window.getSelection()?.removeAllRanges();
  }, [highlightToolbar, currentHighlightKey, currentHighlights, saveHighlights]);

  const [history, setHistory] = useState([]);
  const [savedSession, setSavedSession] = useState(null);
  const [loading, setLoading] = useState(false);
  const [saveSuccessMessage, setSaveSuccessMessage] = useState('');
  const [toast, setToast] = useState(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState(null);

  const showToast = (message) => {
    setToast(message);
    setTimeout(() => setToast(null), 3000);
  };

  useEffect(() => {
    let isMounted = true;
    const initExams = async () => {
      try {
        const [histRes, sessRes] = await Promise.allSettled([
          API.get('exams/history/'),
          API.get(`exams/session/${selectedYear}/`)
        ]);
        if (!isMounted) return;
        if (histRes.status === 'fulfilled') {
          setHistory(histRes.value.data || []);
        }
        if (sessRes.status === 'fulfilled' && sessRes.value.data && !sessRes.value.data.exam_submitted) {
          setSavedSession(sessRes.value.data);
        } else if (isMounted) {
          setSavedSession(null);
        }
      } catch (err) {
        if (isMounted) console.error(err);
      }
    };
    initExams();
    return () => { isMounted = false; };
  }, [selectedYear]);

  const fetchHistory = async () => {
    try {
      const res = await API.get('exams/history/');
      setHistory(res.data || []);
    } catch (err) {
      console.error('Erreur chargement historique:', err);
    }
  };

  const checkSavedSession = async (year) => {
    try {
      const apiYear = year === 'MIX' ? 9999 : year;
      const res = await API.get(`exams/session/${apiYear}/`);
      if (res.data && !res.data.exam_submitted) {
        setSavedSession(res.data);
      } else {
        setSavedSession(null);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const isOptionMatch = (q, chosenOpt) => {
    if (!q || !chosenOpt) return false;
    const correctRaw = q.correct_option || '';
    const validCorrectKeys = correctRaw.split(',').map(s => s.trim().toUpperCase()).filter(Boolean);
    if (validCorrectKeys.includes(chosenOpt.toUpperCase())) return true;
    const chosenText = (q[`option_${chosenOpt.toLowerCase()}`] || '').trim().toLowerCase();
    if (!chosenText) return false;
    const correctTexts = validCorrectKeys.map(k => (q[`option_${k.toLowerCase()}`] || '').trim().toLowerCase()).filter(Boolean);
    return correctTexts.includes(chosenText);
  };

  const startExam = async (resume = false, sessionToResume = null) => {
    setLoading(true);
    try {
      const targetSession = sessionToResume || (resume ? savedSession : null);
      const targetYear = targetSession ? (targetSession.exam_year === 9999 ? 'MIX' : targetSession.exam_year) : selectedYear;
      const isMix = targetYear === 'MIX';

      const cacheKey = `${targetYear}_${selectedDomainFilter}_${selectedLangFilter}`;
      let filteredQuestions = (!isMix ? examQuestionsCache.get(cacheKey) : null) || null;

      if (!filteredQuestions) {
        let queryUrl = isMix
          ? `questions/?source_type=past_exam`
          : `questions/?year=${targetYear}&source_type=past_exam`;
        if (selectedDomainFilter !== 'ALL') {
          queryUrl += `&domain=${selectedDomainFilter}`;
        }

        const res = await API.get(queryUrl);
        // Filter by language if Sciences Edu selected and language filter active
        const rawQuestions = Array.isArray(res.data) ? res.data : (res.data?.results || []);
        filteredQuestions = rawQuestions;
        if (selectedDomainFilter === 'SCIENCES_EDU') {
          if (selectedLangFilter === 'fr') {
            const frQuestions = rawQuestions.filter(q => {
              const text = (q.question_text || '') + ' ' + (q.option_a || '') + ' ' + (q.option_b || '');
              const arabicCharCount = (text.match(/[\u0600-\u06FF]/g) || []).length;
              return arabicCharCount <= 5;
            });
            if (frQuestions.length > 0) {
              filteredQuestions = frQuestions;
            }
          } else {
            const arabicQuestions = rawQuestions.filter(q => {
              const text = (q.question_text || '') + ' ' + (q.option_a || '') + ' ' + (q.option_b || '');
              const arabicCharCount = (text.match(/[\u0600-\u06FF]/g) || []).length;
              return arabicCharCount > 5;
            });
            if (arabicQuestions.length > 0) {
              filteredQuestions = arabicQuestions;
            }
          }
        } else if (selectedLangFilter !== 'ALL') {
          filteredQuestions = rawQuestions.filter(q => {
            const text = (q.question_text || '') + ' ' + (q.option_a || '') + ' ' + (q.option_b || '');
            const arabicCharCount = (text.match(/[\u0600-\u06FF]/g) || []).length;
            const latinWordCount = (text.match(/\b[a-zA-Z]{4,}\b/g) || []).length;
            const isMainlyArabic = arabicCharCount > 20 || (arabicCharCount > 5 && latinWordCount < 5);
            if (selectedLangFilter === 'ar') return isMainlyArabic;
            if (selectedLangFilter === 'fr') return !isMainlyArabic;
            return true;
          });
        }

        if (filteredQuestions.length === 0) {
          alert(`Aucune question disponible pour ${isMix ? 'ce mélange' : "l'année " + targetYear} avec ce filtre.`);
          setLoading(false);
          return;
        }

        // Deduplicate questions by question_text (and question_number for single year)
        const uniqueList = [];
        const seenKey = new Set();
        for (const q of filteredQuestions) {
          const key = isMix
            ? (q.question_text || '').trim().slice(0, 60)
            : `${q.question_number || ''}_${(q.question_text || '').trim().slice(0, 30)}`;
          if (!seenKey.has(key)) {
            seenKey.add(key);
            uniqueList.push(q);
          }
        }
        filteredQuestions = uniqueList;

        if (isMix) {
          // Fisher-Yates shuffle across all years for realistic Mock Exam
          for (let i = filteredQuestions.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [filteredQuestions[i], filteredQuestions[j]] = [filteredQuestions[j], filteredQuestions[i]];
          }
          const officialLimit = selectedDomainFilter === 'SPECIALITE' ? 80 : 60;
          filteredQuestions = filteredQuestions.slice(0, officialLimit);
        } else {
          // Natural numerical sort by question_number (Q61, Q62... Q120)
          filteredQuestions.sort((a, b) => {
            const numA = parseInt((a.question_number || '').replace(/\D/g, ''), 10) || 0;
            const numB = parseInt((b.question_number || '').replace(/\D/g, ''), 10) || 0;
            return numA - numB;
          });
          examQuestionsCache.set(cacheKey, filteredQuestions);
        }
      }

      setQuestions(filteredQuestions);
      setReviewFilter('all');

      if (targetSession) {
        setSelectedYear(targetSession.exam_year === 9999 ? 'MIX' : targetSession.exam_year);
        setCurrentSessionId(targetSession.id);
        setCurrentIndex(targetSession.current_index || 0);
        setQuizAttempts(targetSession.quiz_attempts_json || {});
        setQuizScore(targetSession.quiz_score || 0);
        setMode(targetSession.quiz_mode || 'Entraînement');
        setExamSubmitted(Boolean(targetSession.exam_submitted));
      } else {
        setCurrentSessionId(null);
        setCurrentIndex(0);
        setQuizAttempts({});
        setQuizScore(0);
        setExamSubmitted(false);
      }

      if (mode === 'Examen') {
        const duration = selectedDomainFilter === 'SPECIALITE' ? 120 * 60 : 90 * 60;
        setTimeLeftSeconds(duration);
      }

      setQuizActive(true);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const saveSession = async (index, attempts, score, submitted = false, overrideQuestionsLen = null) => {
    try {
      const apiYear = selectedYear === 'MIX' ? 9999 : selectedYear;
      const res = await API.post(`exams/session/${apiYear}/`, {
        session_id: currentSessionId,
        current_index: index,
        quiz_attempts_json: attempts,
        quiz_score: score,
        total_questions: overrideQuestionsLen ?? questions.length,
        exam_submitted: submitted,
        quiz_mode: mode
      });
      if (res.data && res.data.id) {
        setCurrentSessionId(res.data.id);
      }
      fetchHistory();
      return res.data;
    } catch (err) {
      console.error('Erreur sauvegarde:', err);
    }
  };

  const handleManualSave = async () => {
    await saveSession(currentIndex, quizAttempts, quizScore, examSubmitted);
    setSaveSuccessMessage('💾 Test enregistré dans votre historique avec succès !');
    setTimeout(() => setSaveSuccessMessage(''), 3500);
  };

  const handleOptionSelect = async (questionId, option) => {
    if (examSubmitted) return;

    // In Mode Examen (QCU Système Canadien): NO immediate feedback, allow changing or clearing choice!
    if (mode === 'Examen') {
      const prevChoice = quizAttempts[questionId]?.choice;
      const newAttempts = { ...quizAttempts };
      if (prevChoice === option) {
        // Clicking same option clears selection (Abstention = 0 pt)
        delete newAttempts[questionId];
      } else {
        newAttempts[questionId] = { choice: option };
      }
      setQuizAttempts(newAttempts);
      return;
    }

    if (quizAttempts[questionId]) return; // déjà répondu en mode Entraînement

    try {
      const res = await API.post(`questions/${questionId}/attempt/`, { chosen_option: option });
      const isCorrect = res.data.is_correct;

      const newAttempts = {
        ...quizAttempts,
        [questionId]: { choice: option, is_correct: isCorrect, details: res.data }
      };

      const newScore = isCorrect ? quizScore + 1 : quizScore;

      setQuizAttempts(newAttempts);
      setQuizScore(newScore);

      saveSession(currentIndex, newAttempts, newScore, examSubmitted);
    } catch (err) {
      console.error(err);
    }
  };

  const handleClearExamChoice = (questionId) => {
    if (examSubmitted || mode !== 'Examen') return;
    const newAttempts = { ...quizAttempts };
    delete newAttempts[questionId];
    setQuizAttempts(newAttempts);
  };

  const handlePause = async () => {
    await saveSession(currentIndex, quizAttempts, quizScore, false);
    setQuizActive(false);
    fetchHistory();
    checkSavedSession(selectedYear);
  };

  const handleDeleteHistorySession = (sessionId, e) => {
    e.stopPropagation();
    setDeleteConfirmId(sessionId);
  };

  const confirmDeleteSession = async (sessionId) => {
    try {
      await API.delete(`exams/session/detail/${sessionId}/`);
      fetchHistory();
      checkSavedSession(selectedYear);
      showToast("Test supprimé de l'historique avec succès !");
    } catch (err) {
      console.error(err);
    }
  };

  const toggleBookmark = async (questionId) => {
    try {
      const res = await API.post(`bookmarks/${questionId}/toggle/`);
      setQuestions(prev => prev.map(q => q.id === questionId ? { ...q, is_bookmarked: res.data.is_bookmarked } : q));
    } catch (err) {
      console.error(err);
    }
  };

  const handleJump = (newIdx) => {
    setCurrentIndex(newIdx);
    if (mode !== 'Examen') {
      saveSession(newIdx, quizAttempts, quizScore, examSubmitted);
    }
  };

  const handleSubmitExam = async () => {
    if (mode === 'Examen') {
      let correctCount = 0;
      let wrongCount = 0;
      const evaluatedAttempts = { ...quizAttempts };
      const attemptPromises = [];

      for (const q of questions) {
        const att = evaluatedAttempts[q.id];
        if (att && att.choice) {
          const ok = isOptionMatch(q, att.choice);
          evaluatedAttempts[q.id] = { ...att, is_correct: ok };
          if (ok) correctCount++;
          else wrongCount++;
          attemptPromises.push(
            API.post(`questions/${q.id}/attempt/`, { chosen_option: att.choice }).catch(() => null)
          );
        }
      }

      const canadianScore = correctCount - wrongCount;
      setQuizAttempts(evaluatedAttempts);
      setQuizScore(canadianScore);
      setExamSubmitted(true);
      Promise.allSettled(attemptPromises);
      await saveSession(currentIndex, evaluatedAttempts, canadianScore, true);
    } else {
      setExamSubmitted(true);
      await saveSession(currentIndex, quizAttempts, quizScore, true);
    }
  };

  useEffect(() => {
    if (!quizActive || mode !== 'Examen' || examSubmitted || timeLeftSeconds <= 0) return;
    const interval = setInterval(() => {
      setTimeLeftSeconds(prev => {
        if (prev <= 1) {
          clearInterval(interval);
          handleSubmitExam();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [quizActive, mode, examSubmitted, timeLeftSeconds]);

  const formatTimer = (secs) => {
    const h = Math.floor(secs / 3600);
    const m = Math.floor((secs % 3600) / 60);
    const s = secs % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const openQuestionAiChat = (q, attempt) => {
    setChatQuestion(q);
    setChatAttempt(attempt);
    setChatModalOpen(true);
    setChatMessages([
      {
        role: 'assistant',
        content: `Bonjour ! Je suis votre Tuteur Pédagogique IA. Avez-vous des questions ou des hésitations sur la question **${q.question_number || ''}**, la réponse choisie (**Option ${attempt?.choice || 'aucune'}**) ou la solution officielle (**Option ${q.correct_option}**) ?`
      }
    ]);
  };

  const handleSendChatMessage = async (presetText = null) => {
    const messageToSend = presetText || chatInput.trim();
    if (!messageToSend || chatLoading || !chatQuestion) return;

    const userMsg = { role: 'user', content: messageToSend };
    const updatedMessages = [...chatMessages, userMsg];
    setChatMessages(updatedMessages);
    setChatInput('');
    setChatLoading(true);

    try {
      const res = await API.post('ai/ask-question/', {
        question_text: chatQuestion.question_text,
        option_a: chatQuestion.option_a,
        option_b: chatQuestion.option_b,
        option_c: chatQuestion.option_c,
        option_d: chatQuestion.option_d,
        correct_option: chatQuestion.correct_option,
        chosen_option: chatAttempt?.choice || '',
        explanation: chatQuestion.explanation || '',
        user_message: messageToSend,
        chat_history: updatedMessages
      });

      const aiMsg = { role: 'assistant', content: res.data.reply };
      setChatMessages(prev => [...prev, aiMsg]);
    } catch (err) {
      console.error(err);
      setChatMessages(prev => [...prev, {
        role: 'assistant',
        content: "⚠️ Une erreur est survenue lors de la communication avec l'Assistant IA. Veuillez réessayer."
      }]);
    } finally {
      setChatLoading(false);
    }
  };

  // --- HOME / SELECTION SCREEN ---
  if (!quizActive) {
    return (
      <div className="max-w-5xl mx-auto py-2 space-y-4">
        {/* Admin Domain Switcher Bar */}
        {isAdmin && (
          <div className="flex flex-col sm:flex-row items-center gap-3 p-3 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider shrink-0">Basculer le Domaine (Vue Admin) :</span>
            <div className="flex items-center gap-2 w-full sm:w-auto flex-wrap">
              <button
                type="button"
                onClick={() => { setAdminCategoryView('CRMEF'); setSelectedYear(2025); setSelectedDomainFilter('SPECIALITE'); }}
                className={`flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${adminCategoryView === 'CRMEF'
                  ? 'bg-[#03594e] text-white shadow-md'
                  : 'bg-slate-100 dark:bg-slate-950 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-800'
                  }`}
              >
                <GraduationCap className="w-4 h-4 text-[#F8C62F]" /> Concours Enseignement CRMEF
              </button>

              <button
                type="button"
                onClick={() => { setAdminCategoryView('CONCOURS_ETAT'); setSelectedYear(2001); setSelectedDomainFilter('ALL'); }}
                className={`flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${adminCategoryView === 'CONCOURS_ETAT'
                  ? 'bg-[#03594e] text-white shadow-md'
                  : 'bg-slate-100 dark:bg-slate-950 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-800'
                  }`}
              >
                <Building2 className="w-4 h-4 text-[#F8C62F]" /> Concours de l'État (IT, Data & IA)
              </button>
            </div>
          </div>
        )}

        {/* Compact Combined Header & Tabs Row */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200/80 dark:border-slate-800">
          <div className="space-y-0.5">
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white tracking-tight flex items-center gap-2">
              <FileText className="w-5 h-5 text-[#03594e] dark:text-[#F8C62F]" />
              {isStateConcours ? "Examens Blancs Ciblés (50 QCMs)" : "Annales : Examens Réels (2018-2025)"}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
              {isStateConcours
                ? "Sélectionnez un examen blanc parmi les 6 sujets de 50 questions à choix multiples."
                : "Entraînez-vous sur les vrais sujets de concours. Sessions sauvegardées automatiquement."}
            </p>
          </div>

          {/* Right: Tab Navigation + Pause Action Pill */}
          <div className="flex items-center gap-2 shrink-0 flex-wrap">
            <div className="flex items-center gap-1.5 p-1 rounded-2xl bg-slate-100 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
              <button
                onClick={() => setActiveTab('new')}
                className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${activeTab === 'new'
                  ? 'bg-[#03594e] text-white shadow-md'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
              >
                <Play className="w-3.5 h-3.5 text-[#F8C62F]" /> Démarrer un Examen
              </button>

              <button
                onClick={() => { setActiveTab('saved'); fetchHistory(); }}
                className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${activeTab === 'saved'
                  ? 'bg-[#03594e] text-white shadow-md'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
              >
                <History className="w-3.5 h-3.5 text-[#F8C62F]" /> Mes Tests ({history.length})
              </button>
            </div>

            {/* Reprendre Session en Pause Pill */}
            {savedSession && (
              <div className="flex items-center gap-1">
                <button
                  onClick={() => startExam(true)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-extrabold bg-[#F8C62F] hover:bg-[#e0b227] text-[#1B1D21] shadow-md transition-all cursor-pointer"
                  title={`Reprendre Q${savedSession.current_index + 1}`}
                >
                  <Pause className="w-3.5 h-3.5 text-[#03594e]" />
                  Reprendre (Q{savedSession.current_index + 1})
                </button>

                <button
                  onClick={() => startExam(false)}
                  className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-900 hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white border border-slate-200 dark:border-slate-800 text-xs font-bold transition-all cursor-pointer"
                  title="Ignorer la pause et recommencer à zéro"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* TAB 1: NEW EXAM SETUP */}
        {activeTab === 'new' && (
          <div className="space-y-4">

            {isStateConcours ? (
              /* STATE CONCOURS 6 TARGETED EXAMS GRID */
              <div className="p-8 rounded-3xl space-y-6 bg-white border border-[#d4ede9]" style={{ boxShadow: '0 8px 30px rgba(3,89,78,0.06)' }}>
                <div className="flex items-center justify-between">
                  <h3 className="text-lg font-black text-[#1a2e2a] flex items-center gap-2">
                    <FileText className="w-5 h-5 text-[#03594e]" /> Choisissez votre Examen Blanc (50 QCMs)
                  </h3>
                  <div className="flex items-center gap-2 p-1 rounded-xl bg-[#f0f9f8] border border-[#d4ede9]">
                    <button
                      type="button"
                      onClick={() => setMode('Entraînement')}
                      className="px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all"
                      style={mode === 'Entraînement' ? { background: '#03594e', color: '#ffffff' } : { color: '#6b8c87' }}
                    >
                      Entraînement
                    </button>
                    <button
                      type="button"
                      onClick={() => setMode('Examen')}
                      className="px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all"
                      style={mode === 'Examen' ? { background: '#03594e', color: '#ffffff' } : { color: '#6b8c87' }}
                    >
                      Examen Blanc
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {[
                    { year: 2001, title: "Examen 01", subtitle: "Machine Learning Supervisé & Non Supervisé", count: "50 QCMs", level: "Niveau Moyen" },
                    { year: 2002, title: "Examen 02", subtitle: "Deep Learning, CNN & PyTorch", count: "50 QCMs", level: "Niveau Moyen" },
                    { year: 2003, title: "Examen 03", subtitle: "NLP, Transformers (BERT/GPT) & RAG", count: "50 QCMs", level: "Niveau Moyen" },
                    { year: 2004, title: "Examen 04", subtitle: "Algorithmique, Structures & Design Patterns", count: "50 QCMs", level: "Niveau Moyen" },
                    { year: 2005, title: "Examen 05", subtitle: "Administration de Bases de Données & SQL Tuning", count: "50 QCMs", level: "Niveau Moyen" },
                    { year: 2006, title: "Examen 06", subtitle: "MLOps, Conteneurisation & Synthèse Concours", count: "50 QCMs", level: "Niveau Moyen" },
                  ].map((ex) => {
                    const isSelected = selectedYear === ex.year;
                    return (
                      <div
                        key={ex.year}
                        onClick={() => { setSelectedYear(ex.year); setSelectedDomainFilter('ALL'); }}
                        className="group relative flex flex-col justify-between p-5 rounded-2xl text-left cursor-pointer transition-all duration-300 hover:-translate-y-0.5 hover:shadow-xl overflow-hidden"
                        style={{
                          border: isSelected ? '2px solid #03594e' : '1px solid #d4ede9',
                          background: isSelected ? 'rgba(3,89,78,0.04)' : '#ffffff',
                          boxShadow: isSelected ? '0 8px 24px rgba(3,89,78,0.12)' : '0 4px 16px rgba(3,89,78,0.04)',
                        }}
                      >
                        {/* Colored Top Accent Bar */}
                        <div style={{ height: 4, background: isSelected ? 'linear-gradient(90deg,#03594e,#F8C62F)' : '#e8f5f3' }} className="absolute top-0 left-0 right-0" />

                        <div className="flex items-center justify-between mb-3 pt-1">
                          <span
                            className="px-3 py-1 rounded-full font-extrabold text-xs"
                            style={isSelected ? { background: '#F8C62F', color: '#1B1D21' } : { background: 'rgba(3,89,78,0.08)', color: '#03594e' }}
                          >
                            {ex.title}
                          </span>
                          <span className="text-[11px] font-bold" style={{ color: '#6b8c87' }}>
                            {ex.count} • {ex.level}
                          </span>
                        </div>
                        <h4 className="font-extrabold text-sm leading-snug" style={{ color: '#1a2e2a' }}>
                          {ex.subtitle}
                        </h4>
                      </div>
                    );
                  })}
                </div>

                <button
                  onClick={() => startExam(false)}
                  disabled={loading}
                  className="w-full py-4 rounded-2xl font-extrabold text-base shadow-xl transition-all flex items-center justify-center gap-2 cursor-pointer hover:scale-[1.01]"
                  style={{
                    background: 'linear-gradient(135deg, #03594e 0%, #046a5d 100%)',
                    color: '#ffffff',
                    boxShadow: '0 12px 32px rgba(3,89,78,0.25)',
                  }}
                >
                  {loading ? "Chargement des 50 QCMs..." : (
                    <>
                      <Play className="w-5 h-5 text-[#F8C62F]" /> Lancer l'Examen {selectedYear >= 2000 ? `0${selectedYear - 2000}` : selectedYear} (50 QCMs)
                    </>
                  )}
                </button>
              </div>
            ) : (
              /* CRMEF EXAMS SETUP - NEW ELEGANT STRUCTURE */
              <div className="p-5 sm:p-6 rounded-3xl space-y-4 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-lg">

                {/* Header Row: Title + Mode Pill Switcher */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
                  <div className="space-y-0.5">
                    <h3 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
                      <FileText className="w-5 h-5 text-[#03594e] dark:text-[#F8C62F]" />
                      Configuration de l'Épreuve du Concours
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                      Personnalisez votre épreuve et choisissez l'année d'entraînement
                    </p>
                  </div>

                  {/* Mode Pill Switcher */}
                  <div className="flex items-center gap-1.5 p-1 rounded-2xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 shrink-0 self-start sm:self-auto">
                    <button
                      type="button"
                      onClick={() => setMode('Entraînement')}
                      className={`px-3.5 py-2 rounded-xl text-xs font-extrabold transition-all flex items-center gap-1.5 cursor-pointer ${mode === 'Entraînement'
                        ? 'bg-[#03594e] text-white shadow-md'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                    >
                      💡 Entraînement
                    </button>
                    <button
                      type="button"
                      onClick={() => { setMode('Examen'); setSelectedYear('MIX'); }}
                      className={`px-3.5 py-2 rounded-xl text-xs font-extrabold transition-all flex items-center gap-1.5 cursor-pointer ${mode === 'Examen'
                        ? 'bg-[#03594e] text-white shadow-md'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                        }`}
                    >
                      ⏱️ Examen Blanc (Système Canadien)
                    </button>
                  </div>
                </div>

                {/* Système Canadien Info Banner when Examen Blanc is active */}
                {mode === 'Examen' && (
                  <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300/60 dark:border-amber-700/50 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 font-bold text-amber-900 dark:text-amber-200">
                      <span>🍁</span>
                      <span>Conditions réelles QCU • Système Canadien :</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                      <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">+1 pt Bonne</span>
                      <span className="px-2 py-0.5 rounded-md bg-red-500/15 text-red-700 dark:text-red-300">-1 pt Mauvaise</span>
                      <span className="px-2 py-0.5 rounded-md bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300">0 pt Abstention</span>
                      <span className="text-amber-800 dark:text-amber-300">• Correction uniquement à la fin</span>
                    </div>
                  </div>
                )}

                {/* Section 1: Type d'Épreuve (Grid of Interactive Cards) */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-extrabold text-slate-900 dark:text-white uppercase tracking-wider">
                      1. Choisir le Type d'Épreuve
                    </label>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    {[
                      {
                        id: 'SPECIALITE',
                        title: 'Spécialité Info',
                        subtitle: 'Algo, BDD, Web, Systèmes & Réseaux',
                        icon: Code2,
                        badge: 'Épreuve 1'
                      },
                      {
                        id: 'DIDACTIQUE',
                        title: 'Didactique Info',
                        subtitle: 'Orientations & Démarches pédagogiques',
                        icon: GraduationCap,
                        badge: 'Épreuve 2'
                      },
                      {
                        id: 'SCIENCES_EDU',
                        title: 'علوم التربية',
                        subtitle: 'Psychologie & Théories de l’éducation',
                        icon: Brain,
                        badge: 'Épreuve 3'
                      }
                    ].map((ep) => {
                      const isSelected = selectedDomainFilter === ep.id;
                      const IconComp = ep.icon;
                      return (
                        <div
                          key={ep.id}
                          onClick={() => setSelectedDomainFilter(ep.id)}
                          className={`group relative p-5 sm:p-6 rounded-2xl border-2 text-left cursor-pointer transition-all duration-300 flex flex-col justify-between space-y-4 min-h-[145px] ${isSelected
                            ? 'border-[#03594e] bg-[#03594e]/5 dark:bg-[#03594e]/15 shadow-lg ring-2 ring-[#03594e]/20 scale-[1.01]'
                            : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 hover:border-[#03594e]/50 dark:hover:border-slate-700 hover:shadow-md'
                            }`}
                        >
                          <div className="flex items-center justify-between">
                            <div className={`p-2.5 rounded-xl transition-all ${isSelected ? 'bg-[#03594e] text-[#F8C62F]' : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-400 group-hover:text-[#03594e]'
                              }`}>
                              <IconComp className="w-5 h-5" />
                            </div>
                            <span className={`text-xs font-extrabold px-2.5 py-1 rounded-full ${isSelected ? 'bg-[#F8C62F] text-[#1B1D21]' : 'bg-slate-100 dark:bg-slate-900 text-slate-500 dark:text-slate-400'
                              }`}>
                              {ep.badge}
                            </span>
                          </div>

                          <div>
                            <h4 className="font-extrabold text-sm sm:text-base text-slate-900 dark:text-white group-hover:text-[#03594e] dark:group-hover:text-[#F8C62F] transition-colors">
                              {ep.title}
                            </h4>
                            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium leading-relaxed mt-1">
                              {ep.subtitle}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Section 2: Année du Concours (Interactive Year Chips with inline Language Selector) */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-extrabold text-slate-900 dark:text-white uppercase tracking-wider">
                      2. Choisir l'Année du Concours
                    </label>
                    <span className="text-[11px] text-slate-400 font-medium">Sujets réels vérifiés</span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-9 gap-2">
                    {/* Special MIX (Mélange toutes années) Card */}
                    <div className="flex flex-col gap-1.5">
                      <button
                        type="button"
                        onClick={() => setSelectedYear('MIX')}
                        className={`w-full py-3 px-2 rounded-2xl text-xs font-extrabold transition-all border flex flex-col items-center justify-center gap-0.5 cursor-pointer ${selectedYear === 'MIX'
                          ? 'bg-[#03594e] border-[#03594e] text-[#ffffff] shadow-md scale-[1.02]'
                          : 'bg-amber-50/70 dark:bg-amber-950/20 border-amber-300/70 dark:border-amber-700/50 text-amber-900 dark:text-amber-200 hover:border-amber-400'
                          }`}
                      >
                        <span className={selectedYear === 'MIX' ? 'text-[#F8C62F] text-[10px]' : 'text-amber-600 dark:text-amber-400 text-[10px]'}>Aléatoire</span>
                        <span className="text-sm font-black">🎲 Mélange</span>
                      </button>

                      {selectedDomainFilter === 'SCIENCES_EDU' && selectedYear === 'MIX' && (
                        <div className="flex items-center gap-1 p-0.5 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                          <button
                            type="button"
                            onClick={() => setSelectedLangFilter('ar')}
                            className={`flex-1 py-1 rounded-lg text-[10px] font-black transition-all cursor-pointer ${selectedLangFilter !== 'fr'
                              ? 'bg-[#03594e] text-white shadow-sm'
                              : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white'
                              }`}
                          >
                            عربية
                          </button>
                          <button
                            type="button"
                            onClick={() => setSelectedLangFilter('fr')}
                            className={`flex-1 py-1 rounded-lg text-[10px] font-black transition-all cursor-pointer ${selectedLangFilter === 'fr'
                              ? 'bg-[#03594e] text-white shadow-sm'
                              : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white'
                              }`}
                          >
                            Français
                          </button>
                        </div>
                      )}
                    </div>

                    {activeYears.map(y => {
                      const isSelected = selectedYear === y;
                      return (
                        <div key={y} className="flex flex-col gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSelectedYear(y)}
                            className={`w-full py-3 px-2 rounded-2xl text-xs font-extrabold transition-all border flex flex-col items-center justify-center gap-0.5 cursor-pointer ${isSelected
                              ? 'bg-[#03594e] border-[#03594e] text-[#ffffff] shadow-md scale-[1.02]'
                              : 'bg-white dark:bg-slate-950 border-slate-200/80 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700'
                              }`}
                          >
                            <span className={isSelected ? 'text-[#F8C62F]' : 'text-slate-400 text-[10px]'}>Session</span>
                            <span className="text-sm font-black">{y}</span>
                          </button>

                          {/* Compact Language Selector under selected year for Sciences de l'Éducation */}
                          {selectedDomainFilter === 'SCIENCES_EDU' && isSelected && (
                            <div className="flex items-center gap-1 p-0.5 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                              <button
                                type="button"
                                onClick={() => setSelectedLangFilter('ar')}
                                className={`flex-1 py-1 rounded-lg text-[10px] font-black transition-all cursor-pointer ${selectedLangFilter !== 'fr'
                                  ? 'bg-[#03594e] text-white shadow-sm'
                                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white'
                                  }`}
                              >
                                عربية
                              </button>
                              <button
                                type="button"
                                onClick={() => setSelectedLangFilter('fr')}
                                className={`flex-1 py-1 rounded-lg text-[10px] font-black transition-all cursor-pointer ${selectedLangFilter === 'fr'
                                  ? 'bg-[#03594e] text-white shadow-sm'
                                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white'
                                  }`}
                              >
                                Français
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Launch CTA Bar */}
                <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-4 border-t border-slate-100 dark:border-slate-800">
                  <div className="text-xs text-slate-500 dark:text-slate-400 font-medium flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-[#03594e] dark:bg-[#F8C62F] animate-pulse" />
                    <span>
                      {selectedYear === 'MIX' ? (
                        <>Sujet <strong className="text-slate-900 dark:text-white">Mélange Complet ({selectedDomainFilter === 'SPECIALITE' ? '80 QCU' : '60 QCU'})</strong></>
                      ) : (
                        <>Concours <strong className="text-slate-900 dark:text-white">{selectedYear}</strong></>
                      )} • Épreuve : <strong className="text-slate-900 dark:text-white">
                        {selectedDomainFilter === 'SPECIALITE' ? 'Spécialité Info' : selectedDomainFilter === 'DIDACTIQUE' ? 'Didactique Info' : 'علوم التربية'}
                      </strong> • Mode <strong className="text-slate-900 dark:text-white">{mode === 'Examen' ? 'Examen Blanc (Canadien)' : mode}</strong>
                    </span>
                  </div>

                  <button
                    onClick={() => startExam(false)}
                    disabled={loading}
                    className="w-full sm:w-auto px-7 py-3 rounded-2xl font-extrabold text-xs shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer hover:bg-[#e0b227] bg-[#F8C62F] text-[#1B1D21] shrink-0"
                  >
                    {loading ? "Chargement du sujet..." : (
                      <>
                        <Play className="w-4 h-4 text-[#03594e] fill-[#03594e]" /> {mode === 'Examen' ? (selectedYear === 'MIX' ? "Lancer l'Examen Blanc (Mélange)" : `Lancer l'Examen Blanc ${selectedYear}`) : `Lancer le Concours ${selectedYear === 'MIX' ? 'Mélange' : selectedYear}`}
                      </>
                    )}
                  </button>
                </div>

              </div>
            )}
          </div>
        )}

        {/* TAB 2: SAVED TESTS & HISTORY */}
        {activeTab === 'saved' && (
          <div className="space-y-4">
            {history.length === 0 ? (
              <div className="p-12 text-center space-y-4 rounded-3xl bg-white border border-[#d4ede9]">
                <History className="w-12 h-12 text-[#03594e] mx-auto opacity-60" />
                <h3 className="text-lg font-bold text-slate-800">Aucun test enregistré pour l'instant</h3>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  Lorsque vous passez ou mettez en pause un test, vos questions, réponses et scores apparaissent ici.
                </p>
                <button
                  onClick={() => setActiveTab('new')}
                  className="px-6 py-2.5 rounded-xl bg-[#03594e] hover:bg-[#02473e] text-white font-extrabold text-xs shadow-md transition-all"
                >
                  🚀 Démarrer mon premier test
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {history.map((session) => {
                  const total = session.total_questions || 80;
                  const scorePct = Math.round(((session.quiz_score || 0) / total) * 100);
                  const isSubmitted = session.exam_submitted;
                  const dateStr = session.updated_at ? new Date(session.updated_at).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : 'Récemment';

                  return (
                    <div
                      key={session.id}
                      className="glass-card p-6 rounded-3xl space-y-4 border border-slate-200 dark:border-slate-800 hover:border-[#03594e]/40 transition-all flex flex-col justify-between"
                    >
                      <div className="space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="px-3 py-1 rounded-full bg-[#03594e]/10 text-[#03594e] dark:text-[#F8C62F] border border-[#03594e]/20 text-xs font-extrabold">
                            Concours {session.exam_year}
                          </span>
                          <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${isSubmitted
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                            : 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30'
                            }`}>
                            {isSubmitted ? '🟢 Terminé' : `🟡 En cours (Q${session.current_index + 1})`}
                          </span>
                        </div>

                        <div>
                          <h4 className="font-bold text-slate-900 dark:text-white text-base">
                            Session {session.quiz_mode || 'Entraînement'}
                          </h4>
                          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-1">
                            <Clock className="w-3.5 h-3.5" /> Enregistré le {dateStr}
                          </div>
                        </div>

                        {/* Score Bar */}
                        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center justify-between">
                          <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">Score de la session :</span>
                          <span className="text-sm font-extrabold text-[#03594e] dark:text-[#F8C62F]">
                            {session.quiz_score} / {total} <span className="text-xs font-medium text-slate-400">({scorePct}%)</span>
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 pt-2">
                        <button
                          onClick={() => startExam(true, session)}
                          className="flex-1 py-2.5 px-4 rounded-xl bg-[#03594e] hover:bg-[#02473e] text-white font-bold text-xs shadow-sm flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          {isSubmitted ? <Eye className="w-4 h-4 text-[#F8C62F]" /> : <Play className="w-4 h-4 text-[#F8C62F]" />}
                          {isSubmitted ? 'Revoir la correction' : 'Reprendre le test'}
                        </button>

                        <button
                          onClick={(e) => handleDeleteHistorySession(session.id, e)}
                          className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-red-500/20 hover:text-red-600 text-slate-400 border border-slate-200 dark:border-slate-800 transition-colors cursor-pointer"
                          title="Supprimer cette session"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
        {deleteConfirmId && (
          <div className="fixed top-6 right-6 z-[10000] w-96 max-w-[90vw] p-4 rounded-2xl bg-white dark:bg-slate-900 border border-red-200 dark:border-red-900/50 shadow-2xl space-y-3 animate-fade-in">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-xl bg-red-50 dark:bg-red-950/50 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-900/40 shrink-0">
                <Trash2 className="w-4 h-4 animate-pulse" />
              </div>
              <div className="flex-1">
                <h4 className="text-xs font-black text-slate-900 dark:text-white">
                  Supprimer ce test de l'historique ?
                </h4>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium leading-relaxed mt-0.5">
                  Cette action est définitive et retirera le score de votre historique.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDeleteConfirmId(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => setDeleteConfirmId(null)}
                className="flex-1 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-bold transition-all cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={() => {
                  confirmDeleteSession(deleteConfirmId);
                  setDeleteConfirmId(null);
                }}
                className="flex-1 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-extrabold shadow-md transition-all cursor-pointer"
              >
                Confirmer la suppression
              </button>
            </div>
          </div>
        )}
        {toast && (
          <div className="fixed bottom-6 right-6 z-[9999] px-6 py-4 rounded-2xl bg-slate-900/95 dark:bg-slate-950/95 border border-emerald-500/30 text-emerald-400 text-sm font-semibold shadow-2xl flex items-center gap-2 animate-bounce">
            <CheckCircle2 className="w-5 h-5" />
            <span>{toast}</span>
          </div>
        )}
      </div>
    );
  }

  // --- ACTIVE QUIZ VIEW ---
  const currentAttempt = currentQ ? quizAttempts[currentQ.id] : null;

  return (
    <div className="max-w-4xl mx-auto py-4 sm:py-8 space-y-4 sm:space-y-6 px-1 sm:px-0">
      {/* Toast Save Message */}
      {saveSuccessMessage && (
        <div className="p-4 rounded-2xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-800 dark:text-emerald-200 text-xs font-bold flex items-center gap-2 shadow-lg animate-fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-500" />
          <span>{saveSuccessMessage}</span>
        </div>
      )}

      {/* Top Controls Header */}
      <div className="glass-card p-4 sm:p-6 rounded-2xl flex flex-col md:flex-row items-center justify-between gap-4">
        <div>
          <span className="text-[10px] sm:text-xs font-bold text-[#03594e] dark:text-[#F8C62F] uppercase tracking-wider">
            {selectedYear === 'MIX' ? 'Examen Blanc (Mélange)' : `Concours ${selectedYear}`} • {mode === 'Examen' ? 'Système Canadien (QCU)' : `Mode ${mode}`}
          </span>
          <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white mt-0.5">
            Question {currentIndex + 1} / {questions.length}
            {mode === 'Examen' && !examSubmitted && (
              <span className="ml-2 text-xs font-bold text-slate-500 dark:text-slate-400">
                ({Object.keys(quizAttempts).length} répondues)
              </span>
            )}
          </h2>
        </div>

        <div className="flex items-center gap-2 w-full md:w-auto flex-wrap">
          {/* Countdown Timer in Mode Examen */}
          {mode === 'Examen' && !examSubmitted && (
            <div className={`px-3.5 py-1.5 rounded-xl border font-black text-xs flex items-center gap-1.5 ${
              timeLeftSeconds <= 300
                ? 'bg-red-500/15 border-red-500/40 text-red-600 dark:text-red-400 animate-pulse'
                : 'bg-amber-500/15 border-amber-500/40 text-amber-800 dark:text-amber-300'
            }`}>
              ⏱️ {formatTimer(timeLeftSeconds)}
            </div>
          )}

          {/* Direct Jumper */}
          <select
            value={currentIndex}
            onChange={(e) => handleJump(Number(e.target.value))}
            className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white text-[11px] font-medium focus:outline-none"
          >
            {questions.map((q, idx) => {
              const att = quizAttempts[q.id];
              const tag = mode === 'Examen' && !examSubmitted
                ? (att?.choice ? ` [${att.choice}]` : ' [Vide]')
                : '';
              return (
                <option key={idx} value={idx}>Q{idx + 1}{q.question_number ? ` (${q.question_number})` : ''}{tag}</option>
              );
            })}
          </select>

          {mode === 'Examen' && !examSubmitted && (
            <button
              onClick={handleSubmitExam}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] shadow-sm cursor-pointer"
            >
              <Trophy className="w-3.5 h-3.5 text-[#F8C62F]" /> Terminer
            </button>
          )}

          {/* MANUAL SAVE BUTTON */}
          <button
            onClick={handleManualSave}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#03594e] hover:bg-[#02473e] text-white font-bold text-[11px] shadow-sm cursor-pointer"
            title="Enregistrer manuellement mon avancement"
          >
            <Save className="w-3.5 h-3.5 text-[#F8C62F]" /> Enregistrer
          </button>

          <button
            onClick={handlePause}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-bold text-[11px] shadow-sm cursor-pointer"
          >
            <Pause className="w-3.5 h-3.5" /> Quitter
          </button>
        </div>
      </div>

      {/* Progress Bar */}
      <div className="w-full bg-slate-200 dark:bg-slate-900 rounded-full h-1.5 overflow-hidden">
        <div className="bg-[#03594e] h-1.5 rounded-full transition-all duration-300" style={{ width: `${((currentIndex + 1) / questions.length) * 100}%` }}></div>
      </div>

      {/* Main Question Card */}
      <div className="glass-card p-4 sm:p-8 rounded-2xl sm:rounded-3xl space-y-4 sm:space-y-6 relative">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="px-2 py-0.5 rounded-full bg-[#03594e]/10 text-[#03594e] dark:text-[#F8C62F] border border-[#03594e]/20 text-[10px] sm:text-xs font-bold">
              {currentQ.domain_name}
            </span>
            <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[10px] sm:text-xs font-medium">
              {currentQ.subdomain_name}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {/* PERSONAL NOTE BUTTON */}
            <button
              type="button"
              onClick={() => {
                setActiveNoteText(questionNotes[currentQ.id]?.text || '');
                setActiveNoteOpen(prev => !prev);
              }}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[10px] sm:text-xs font-bold transition-all cursor-pointer ${
                questionNotes[currentQ.id]?.text?.trim()
                  ? 'bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-500/40 shadow-xs'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-700'
              }`}
              title="Ajouter ou consulter votre note personnelle sur cette question"
            >
              <NotebookPen className={`w-3.5 h-3.5 ${questionNotes[currentQ.id]?.text?.trim() ? 'text-amber-600 dark:text-amber-400' : ''}`} />
              <span>
                {questionNotes[currentQ.id]?.text?.trim() ? '📝 Ma Note' : '📝 Note'}
              </span>
            </button>

            {/* FAVORIS BUTTON */}
            <button
              onClick={() => toggleBookmark(currentQ.id)}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[10px] sm:text-xs font-bold transition-all ${currentQ.is_bookmarked ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-700'
                }`}
            >
              <Star className="w-3.5 h-3.5" />
              {currentQ.is_bookmarked ? '★ Favoris' : '⭐ Favoris'}
            </button>
          </div>
        </div>

        {/* EXPANDABLE QUESTION NOTE EDITOR */}
        {activeNoteOpen && (
          <div className="p-4 rounded-2xl bg-gradient-to-r from-amber-500/10 via-yellow-500/10 to-amber-500/5 border border-amber-500/30 shadow-md space-y-3 animate-fade-in my-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-extrabold text-amber-900 dark:text-amber-300">
                <NotebookPen className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                <span>Note personnelle sur la question {currentQ.question_number || `Q${currentIndex + 1}`} :</span>
                {questionNotes[currentQ.id]?.updatedAt && (
                  <span className="text-[10px] font-normal text-slate-500 dark:text-slate-400">
                    {(() => {
                      try {
                        const d = new Date(questionNotes[currentQ.id].updatedAt);
                        return isNaN(d.getTime()) ? '' : `(Enregistrée le ${d.toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })})`;
                      } catch {
                        return '';
                      }
                    })()}
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={() => setActiveNoteOpen(false)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <textarea
              value={activeNoteText}
              onChange={(e) => setActiveNoteText(e.target.value)}
              placeholder="Écrivez vos remarques, nouvelles informations découvertes ou astuces de révision sur cette question..."
              rows={3}
              className="w-full p-3 rounded-xl bg-white dark:bg-slate-950 border border-amber-500/30 text-slate-900 dark:text-white text-xs sm:text-sm font-medium focus:outline-none focus:ring-2 focus:ring-amber-500/50 resize-y shadow-xs"
            />

            <div className="flex items-center justify-between gap-2 pt-1">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => saveQuestionNote(currentQ.id, activeNoteText)}
                  className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-extrabold text-xs shadow-sm flex items-center gap-1.5 cursor-pointer transition-all hover:scale-105"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Enregistrer la note</span>
                </button>

                {activeNoteText && (
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(activeNoteText);
                      showToast("Note copiée dans le presse-papier !");
                    }}
                    className="px-3 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs transition-all cursor-pointer"
                  >
                    Copier
                  </button>
                )}
              </div>

              {questionNotes[currentQ.id]?.text && (
                <button
                  type="button"
                  onClick={() => deleteQuestionNote(currentQ.id)}
                  className="px-3 py-2 rounded-xl bg-red-500/15 hover:bg-red-500/25 text-red-600 dark:text-red-400 font-bold text-xs transition-all cursor-pointer flex items-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Supprimer</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* SAVED NOTE PREVIEW BANNER (IF SAVED AND NOT OPENED) */}
        {!activeNoteOpen && questionNotes[currentQ.id]?.text?.trim() && (
          <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-900 dark:text-amber-200 text-xs flex items-start gap-2.5 shadow-xs my-2">
            <div className="p-1.5 rounded-lg bg-amber-500/20 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5">
              <NotebookPen className="w-4 h-4" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="font-extrabold text-[11px] text-amber-800 dark:text-amber-300 uppercase tracking-wide">
                  📝 Votre note personnelle enregistrée :
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setActiveNoteText(questionNotes[currentQ.id]?.text || '');
                    setActiveNoteOpen(true);
                  }}
                  className="text-[11px] font-bold text-amber-700 dark:text-amber-300 underline hover:text-amber-900 cursor-pointer shrink-0"
                >
                  Modifier la note
                </button>
              </div>
              <p className="text-slate-800 dark:text-slate-200 font-medium whitespace-pre-wrap leading-relaxed">
                {questionNotes[currentQ.id].text}
              </p>
            </div>
          </div>
        )}

        {/* Mode Entraînement: Banner pour consulter le cours associé (Masqué à la demande de l'utilisateur) */}
        {(() => {
          const isArabicQ = /[\u0600-\u06FF]/.test(currentQ.question_text || '');
          const assocCourse = resolveQuestionCourse(currentQ);
          return false && mode === 'Entraînement' && (
            <div
              dir={isArabicQ ? 'rtl' : 'ltr'}
              className="p-3.5 rounded-2xl bg-[#03594e]/10 border border-[#03594e]/20 flex flex-col sm:flex-row items-center justify-between gap-3 shadow-xs"
            >
              <div className="flex items-center gap-2.5 text-xs">
                <div className="p-2 rounded-xl bg-[#03594e] text-white shadow-xs shrink-0">
                  <BookOpen className="w-4 h-4 text-[#F8C62F]" />
                </div>
                <div className={`text-slate-800 dark:text-slate-200 ${isArabicQ ? 'text-right' : 'text-left'}`}>
                  <span className="text-[10px] font-bold text-[#03594e] dark:text-emerald-400 uppercase tracking-wider block">
                    {isArabicQ ? "💡 المفاهيم والدرس المرتبط بهذا السؤال :" : "💡 Notions & Cours associé à cette question :"}
                  </span>
                  <span className="font-extrabold text-xs text-slate-900 dark:text-white">
                    {assocCourse.title || currentQ.course_title || currentQ.subdomain_name}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  const isEdu = currentQ?.domain_code === 'SCIENCES_EDU' || currentQ?.subdomain_code?.startsWith('EDU_');
                  setCourseModalTab('content');
                  setCourseModalLang(isEdu && isArabicQ ? 'ar' : 'fr');
                  setCourseModalOpen(true);
                }}
                className="w-full sm:w-auto px-4 py-2 rounded-xl bg-[#03594e] hover:bg-[#02453d] text-white font-extrabold text-xs shadow-md flex items-center justify-center gap-2 cursor-pointer transition-all hover:scale-105 shrink-0"
              >
                <Eye className="w-3.5 h-3.5 text-[#F8C62F]" />
                <span>{isArabicQ ? "الاطلاع على ملخص الدرس" : "Consulter la Leçon de Cours"}</span>
              </button>
            </div>
          );
        })()}

        {/* Question Text Box */}
        {(() => {
          const isArabicQuestion = /[\u0600-\u06FF]/.test(currentQ.question_text || '');
          const hasRefText = hasReferenceText(currentQ);
          return (
            <>
              {hasRefText && (
                <div className="flex justify-end mb-2">
                  <button
                    type="button"
                    onClick={() => setShowTextModal(true)}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-900 dark:text-amber-300 border border-amber-500/40 text-xs font-extrabold transition-all cursor-pointer shadow-xs hover:scale-105"
                  >
                    <FileText className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    <span>{isArabicQuestion ? "📄 عرض نص الانطلاق (الوثيقة المرجعية)" : "📄 Voir le texte d'appui (Document de référence)"}</span>
                  </button>
                </div>
              )}
              <div
                dir={isArabicQuestion ? 'rtl' : 'ltr'}
                className={`p-3 sm:p-4 rounded-xl sm:rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white text-xs sm:text-sm leading-relaxed ${isArabicQuestion ? 'text-right' : 'text-left'}`}
              >
                <div className="font-bold text-[#03594e] dark:text-[#F8C62F] mb-1.5" dir="ltr">
                  <span className="inline-block">{currentQ.question_number} :</span>
                </div>
                <MarkdownViewer content={(currentQ.question_text || '').replace(/^\[Examen\s+\d+\s*-\s*Q\d+\]\s*/i, '')} />
              </div>

              {/* MCQ Options (A, B, C, D, E) */}
              <div
                dir={isArabicQuestion ? 'rtl' : 'ltr'}
                className={`grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-4 ${isArabicQuestion ? 'text-right' : 'text-left'}`}
              >
                {(() => {
                  const availableKeys = ['A', 'B', 'C', 'D', 'E'];
                  const correctRaw = currentAttempt?.details?.correct_option || currentQ.correct_option || '';
                  const validCorrectKeys = correctRaw.split(',').map(s => s.trim().toUpperCase()).filter(Boolean);
                  const correctTexts = validCorrectKeys.map(k => (currentQ[`option_${k.toLowerCase()}`] || '').trim().toLowerCase()).filter(Boolean);

                  return availableKeys.map((optKey) => {
                    const rawText = currentQ[`option_${optKey.toLowerCase()}`];
                    const optText = rawText || (optKey === 'E' ? (isArabicQuestion ? 'لا شيء مما سبق' : 'Aucune des réponses ci-dessus') : '');
                    if (!optText && optKey === 'E') return null;
                    const isChosen = currentAttempt?.choice === optKey;
                    const isDuplicateOfCorrect = rawText && correctTexts.includes(rawText.trim().toLowerCase());
                    const isThisOptionCorrect = validCorrectKeys.includes(optKey) || isDuplicateOfCorrect;
                    const isFullWidth = optKey === 'E' && availableKeys.length % 2 !== 0;

                    const isExamLive = mode === 'Examen' && !examSubmitted;
                    const showCorrection = (currentAttempt && mode === 'Entraînement') || examSubmitted;

                    let btnStyle = 'bg-slate-50 dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200';
                    if (isExamLive) {
                      if (isChosen) {
                        btnStyle = 'bg-[#03594e]/15 border-2 border-[#03594e] text-[#03594e] dark:text-[#F8C62F] font-bold ring-2 ring-[#03594e]/20';
                      }
                    } else if (isChosen) {
                      if (currentAttempt?.is_correct || isThisOptionCorrect) {
                        btnStyle = 'bg-emerald-500/20 border-emerald-500 text-emerald-800 dark:text-emerald-300 font-bold';
                      } else {
                        btnStyle = 'bg-red-500/20 border-red-500 text-red-800 dark:text-red-300 font-bold';
                      }
                    } else if (showCorrection && isThisOptionCorrect) {
                      btnStyle = 'border-emerald-500/50 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 font-semibold';
                    }

                    return (
                      <button
                        key={optKey}
                        onClick={() => handleOptionSelect(currentQ.id, optKey)}
                        disabled={isExamLive ? false : Boolean(currentAttempt) || examSubmitted}
                        className={`p-3 sm:p-4 rounded-xl border text-xs sm:text-sm font-medium transition-all cursor-pointer ${isArabicQuestion ? 'text-right' : 'text-left'} ${isFullWidth ? 'sm:col-span-2' : ''} ${btnStyle}`}
                      >
                        <strong className="text-[#03594e] dark:text-[#F8C62F] mx-1 inline-block" dir="ltr">{optKey})</strong> {optText}
                      </button>
                    );
                  });
                })()}
              </div>

              {/* Clear choice button in Mode Examen (Strategic Abstention = 0 pt) */}
              {mode === 'Examen' && !examSubmitted && currentAttempt?.choice && (
                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    onClick={() => handleClearExamChoice(currentQ.id)}
                    className="text-[11px] font-bold text-slate-500 hover:text-amber-600 dark:text-slate-400 dark:hover:text-amber-400 underline cursor-pointer"
                  >
                    Effacer ma réponse (Abstention = 0 pt)
                  </button>
                </div>
              )}
            </>
          );
        })()}

        {/* Correction Feedback (Mode Entraînement OR after Mode Examen submission) */}
        {((currentAttempt && mode === 'Entraînement') || examSubmitted) && (
          <div className="space-y-3 pt-3.5 border-t border-slate-200 dark:border-slate-800">
            {(() => {
              const correctRaw = currentAttempt?.details?.correct_option || currentQ.correct_option || '';
              const validCorrectKeys = correctRaw.split(',').map(s => s.trim().toUpperCase()).filter(Boolean);
              const labelCorrect = validCorrectKeys.length > 1 ? validCorrectKeys.join(' ou ') : (validCorrectKeys[0] || correctRaw);
              const isBlank = !currentAttempt?.choice;
              const isRight = Boolean(currentAttempt?.is_correct);
              return (
                <div dir="auto" className={`p-3 sm:p-4 rounded-xl text-[11px] sm:text-xs space-y-2 bidi-plaintext ${
                  isBlank
                    ? 'bg-slate-100 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                    : isRight
                      ? 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                      : 'bg-red-500/10 border border-red-500/30 text-red-700 dark:text-red-300'
                }`}>
                  <div className="font-bold text-xs sm:text-sm" dir="ltr">
                    {isBlank
                      ? `⚪ Sans réponse (0 pt). Bonne réponse : ${labelCorrect}`
                      : isRight
                        ? '✔️ Correct ! (+1 pt)'
                        : `❌ Incorrect${mode === 'Examen' ? ' (-1 pt)' : ''}. Bonne réponse : ${labelCorrect}`}
                  </div>
                  <div dir="auto" className="leading-relaxed bidi-plaintext">
                    <MarkdownViewer content={currentAttempt?.details?.explanation || currentQ.explanation || ''} />
                  </div>
                </div>
              );
            })()}

            {currentQ.astuce && (
              <div dir="auto" className="p-3 sm:p-4 rounded-xl bg-[#03594e]/10 border border-[#03594e]/30 text-[#03594e] dark:text-emerald-300 text-[11px] sm:text-xs font-medium bidi-plaintext space-y-1.5">
                <div className="font-extrabold flex items-center gap-1.5" dir="ltr">
                  <span>⚡</span> <span>Astuce Concours :</span>
                </div>
                <div dir="auto" className="leading-relaxed bidi-plaintext">
                  <MarkdownViewer content={currentQ.astuce || ''} />
                </div>
              </div>
            )}

            {/* Interactive AI Chatbot Callout Banner */}
            <div className="p-4 rounded-2xl bg-[#03594e]/5 border border-[#03594e]/20 flex flex-col sm:flex-row items-center justify-between gap-3 shadow-xs">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-[#03594e] flex items-center justify-center text-[#F8C62F] shadow-sm shrink-0">
                  <Sparkles className="w-5 h-5 text-[#F8C62F] animate-pulse" />
                </div>
                <div>
                  <h4 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white">Vous avez une question sur cette correction ?</h4>
                  <p className="text-[11px] sm:text-xs text-slate-600 dark:text-slate-300 font-medium">Demandez des explications complémentaires ou un exemple au Tuteur IA !</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => openQuestionAiChat(currentQ, currentAttempt)}
                className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-[#03594e] hover:bg-[#02473e] text-white font-bold text-xs shadow-md flex items-center justify-center gap-2 shrink-0 transition-all cursor-pointer"
              >
                <Bot className="w-4 h-4 text-[#F8C62F]" /> Discuter avec l'Assistant IA
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Navigation Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <button
          onClick={() => setCurrentIndex(prev => Math.max(0, prev - 1))}
          disabled={currentIndex === 0}
          className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs disabled:opacity-50 cursor-pointer"
        >
          <ChevronLeft className="w-4 h-4" /> Précédent
        </button>

        {/* SKIP BUTTON */}
        {currentIndex < questions.length - 1 && (
          <button
            onClick={() => setCurrentIndex(prev => prev + 1)}
            className="flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30 font-bold text-xs cursor-pointer"
          >
            <SkipForward className="w-4 h-4" /> Passer (sans répondre)
          </button>
        )}

        {currentIndex < questions.length - 1 ? (
          <button
            onClick={() => setCurrentIndex(prev => prev + 1)}
            className="flex items-center gap-1.5 px-6 py-2.5 rounded-xl bg-[#03594e] hover:bg-[#02473e] text-white font-bold text-xs shadow-md cursor-pointer"
          >
            Suivant <ChevronRight className="w-4 h-4 text-[#F8C62F]" />
          </button>
        ) : (
          <button
            onClick={handleSubmitExam}
            className="flex items-center gap-1.5 px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-lg shadow-emerald-500/20 cursor-pointer"
          >
            <Trophy className="w-4 h-4 text-[#F8C62F]" /> Terminer l'Examen
          </button>
        )}
      </div>

      {/* Exam Final Results Card + Full Correction Review */}
      {examSubmitted && (() => {
        let correctCount = 0;
        let wrongCount = 0;
        let blankCount = 0;
        for (const q of questions) {
          const att = quizAttempts[q.id];
          if (!att || !att.choice) {
            blankCount++;
          } else if (att.is_correct || isOptionMatch(q, att.choice)) {
            correctCount++;
          } else {
            wrongCount++;
          }
        }
        const netCanadian = correctCount - wrongCount;
        const noteSur20 = questions.length > 0 ? Math.max(0, (netCanadian / questions.length) * 20).toFixed(2) : '0.00';

        const filteredReview = questions.filter((q) => {
          const att = quizAttempts[q.id];
          const isBlank = !att || !att.choice;
          const isRight = !isBlank && (att.is_correct || isOptionMatch(q, att.choice));
          if (reviewFilter === 'wrong') return !isBlank && !isRight;
          if (reviewFilter === 'correct') return isRight;
          if (reviewFilter === 'blank') return isBlank;
          return true;
        });

        return (
          <div className="space-y-6">
            <div className="glass-card p-6 sm:p-8 rounded-3xl border-emerald-500/40 text-center space-y-6">
              <div className="w-16 h-16 rounded-full bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/40 flex items-center justify-center mx-auto text-2xl font-bold">
                🏆
              </div>
              <div>
                <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
                  {mode === 'Examen' ? 'Résultats (Système Canadien)' : "Résultats de l'Examen"}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {mode === 'Examen' ? 'Barème officiel : +1 pt bonne réponse • -1 pt mauvaise réponse • 0 pt abstention' : ''}
                </p>
              </div>

              {mode === 'Examen' ? (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-center gap-6">
                    <div>
                      <div className="text-[11px] font-bold uppercase text-slate-400">Score Net</div>
                      <div className={`text-4xl font-black ${netCanadian >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-500'}`}>
                        {netCanadian} <span className="text-lg text-slate-500 dark:text-slate-400 font-normal">/ {questions.length}</span>
                      </div>
                    </div>
                    <div className="h-10 w-px bg-slate-200 dark:bg-slate-800 hidden sm:block" />
                    <div>
                      <div className="text-[11px] font-bold uppercase text-slate-400">Note sur 20</div>
                      <div className="text-4xl font-black text-[#03594e] dark:text-[#F8C62F]">
                        {noteSur20} <span className="text-lg text-slate-500 dark:text-slate-400 font-normal">/ 20</span>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-3 max-w-lg mx-auto">
                    <div className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/30">
                      <div className="text-lg font-black text-emerald-700 dark:text-emerald-300">+{correctCount}</div>
                      <div className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400">Bonnes (+1 pt)</div>
                    </div>
                    <div className="p-3 rounded-2xl bg-red-500/10 border border-red-500/30">
                      <div className="text-lg font-black text-red-600 dark:text-red-400">-{wrongCount}</div>
                      <div className="text-[10px] font-bold text-red-500">Mauvaises (-1 pt)</div>
                    </div>
                    <div className="p-3 rounded-2xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                      <div className="text-lg font-black text-slate-700 dark:text-slate-300">{blankCount}</div>
                      <div className="text-[10px] font-bold text-slate-500">Abstentions (0 pt)</div>
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  <div className="text-4xl font-extrabold text-emerald-600 dark:text-emerald-400">
                    {quizScore} <span className="text-lg text-slate-500 dark:text-slate-400 font-normal">/ {questions.length}</span>
                  </div>
                  <p className="text-sm text-slate-600 dark:text-slate-300">
                    Taux de réussite : {roundPercentage(quizScore, questions.length)}%
                  </p>
                </>
              )}

              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  onClick={() => { setQuizActive(false); setActiveTab('saved'); fetchHistory(); }}
                  className="px-6 py-3 rounded-xl bg-[#03594e] hover:bg-[#02473e] text-white font-bold text-xs flex items-center gap-2 cursor-pointer shadow-md"
                >
                  <History className="w-4 h-4 text-[#F8C62F]" /> Voir mes tests enregistrés
                </button>
                <button
                  onClick={() => setQuizActive(false)}
                  className="px-6 py-3 rounded-xl font-bold text-xs cursor-pointer"
                  style={{ background: '#1e293b', color: '#ffffff' }}
                >
                  Fermer le test
                </button>
              </div>
            </div>

            {/* Full Correction & Explanations Section */}
            <div className="glass-card p-5 sm:p-6 rounded-3xl space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
                <div>
                  <h3 className="text-lg font-black text-slate-900 dark:text-white">
                    📋 Correction Détaillée & Explications
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Analysez chaque question, votre réponse et l'explication officielle
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {[
                    { id: 'all', label: `Toutes (${questions.length})` },
                    { id: 'wrong', label: `Erreurs (${wrongCount})` },
                    { id: 'correct', label: `Correctes (${correctCount})` },
                    { id: 'blank', label: `Vides (${blankCount})` },
                  ].map(tab => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setReviewFilter(tab.id)}
                      className={`px-3 py-1.5 rounded-xl text-[11px] font-extrabold transition-all cursor-pointer ${
                        reviewFilter === tab.id
                          ? 'bg-[#03594e] text-white shadow-xs'
                          : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:text-slate-900'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-4">
                {filteredReview.map((q) => {
                  const idxInExam = questions.findIndex(item => item.id === q.id);
                  const att = quizAttempts[q.id];
                  const isBlank = !att || !att.choice;
                  const isRight = !isBlank && (att.is_correct || isOptionMatch(q, att.choice));
                  const isAr = /[\u0600-\u06FF]/.test(q.question_text || '');
                  const correctKey = (q.correct_option || '').trim();
                  const correctOptText = q[`option_${correctKey.toLowerCase().charAt(0)}`] || '';
                  const chosenOptText = att?.choice ? (q[`option_${att.choice.toLowerCase()}`] || (att.choice === 'E' ? (isAr ? 'لا شيء مما سبق' : 'Aucune des réponses ci-dessus') : '')) : '';

                  return (
                    <div
                      key={q.id}
                      dir={isAr ? 'rtl' : 'ltr'}
                      className={`p-4 sm:p-5 rounded-2xl border space-y-3 ${
                        isBlank
                          ? 'bg-slate-50/70 dark:bg-slate-950/60 border-slate-200 dark:border-slate-800'
                          : isRight
                            ? 'bg-emerald-500/5 border-emerald-500/30'
                            : 'bg-red-500/5 border-red-500/30'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2" dir="ltr">
                        <div className="flex items-center gap-2">
                          <span className="px-2.5 py-0.5 rounded-lg bg-[#03594e] text-white text-[11px] font-black">
                            Q{idxInExam + 1}
                          </span>
                          {q.exam_year && (
                            <span className="px-2 py-0.5 rounded-lg bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[10px] font-bold">
                              {q.exam_year} • {q.question_number}
                            </span>
                          )}
                        </div>
                        <span className={`px-2.5 py-0.5 rounded-lg text-[11px] font-black ${
                          isBlank
                            ? 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                            : isRight
                              ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                              : 'bg-red-500/20 text-red-700 dark:text-red-300'
                        }`}>
                          {isBlank ? '⚪ Abstention (0 pt)' : isRight ? '✔️ Correct (+1 pt)' : '❌ Incorrect (-1 pt)'}
                        </span>
                      </div>

                      <div className={`text-xs sm:text-sm font-semibold text-slate-900 dark:text-white ${isAr ? 'text-right' : 'text-left'}`}>
                        <MarkdownViewer content={(q.question_text || '').replace(/^\[Examen\s+\d+\s*-\s*Q\d+\]\s*/i, '')} />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                        <div className="p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                          <span className="font-bold text-slate-500 block text-[10px]">Votre réponse :</span>
                          <span className={`font-extrabold ${isBlank ? 'text-slate-500' : isRight ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
                            {isBlank ? 'Aucune (Abstention)' : `${att.choice}) ${chosenOptText}`}
                          </span>
                        </div>
                        <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30">
                          <span className="font-bold text-emerald-700 dark:text-emerald-400 block text-[10px]">Réponse officielle :</span>
                          <span className="font-extrabold text-emerald-800 dark:text-emerald-300">
                            {correctKey}) {correctOptText}
                          </span>
                        </div>
                      </div>

                      {q.explanation && (
                        <div dir="auto" className="p-3 rounded-xl bg-white/80 dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-800 text-[11px] sm:text-xs text-slate-700 dark:text-slate-300 leading-relaxed bidi-plaintext">
                          <MarkdownViewer content={q.explanation} />
                        </div>
                      )}

                      {q.astuce && (
                        <div dir="auto" className="p-2.5 rounded-xl bg-[#03594e]/10 border border-[#03594e]/25 text-[#03594e] dark:text-emerald-300 text-[11px] font-semibold bidi-plaintext">
                          ⚡ <MarkdownViewer content={q.astuce} />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        );
      })()}
      {deleteConfirmId && (
        <div className="fixed inset-0 z-[10000] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm"
            onClick={() => setDeleteConfirmId(null)}
          />
          <div className="dark-hero relative glass-card w-full max-w-sm p-6 rounded-3xl border border-red-500/20 text-center space-y-6 shadow-2xl" style={{ background: 'rgba(15, 23, 42, 0.97)', color: '#ffffff' }}>
            <div className="w-14 h-14 rounded-2xl bg-red-500/10 text-red-500 border border-red-500/20 flex items-center justify-center mx-auto">
              <Trash2 className="w-6 h-6 animate-pulse" />
            </div>

            <div className="space-y-2">
              <h3 className="text-lg font-bold" style={{ color: '#ffffff' }}>Confirmation de suppression</h3>
              <p className="text-xs leading-relaxed font-medium" style={{ color: '#94a3b8' }}>
                Voulez-vous vraiment supprimer ce test enregistré de votre historique ?
              </p>
            </div>

            <div className="flex items-center gap-3">
              <button
                onClick={() => setDeleteConfirmId(null)}
                className="flex-1 py-3 rounded-xl text-xs font-bold transition-all cursor-pointer"
                style={{ background: '#1e293b', color: '#ffffff' }}
              >
                Annuler
              </button>
              <button
                onClick={() => {
                  confirmDeleteSession(deleteConfirmId);
                  setDeleteConfirmId(null);
                }}
                className="flex-1 py-3 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold shadow-lg shadow-red-600/20 transition-all cursor-pointer"
              >
                Supprimer
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Interactive AI Chatbot Modal for Question Explanations */}
      {chatModalOpen && chatQuestion && (
        <div className="fixed inset-0 z-[9999] bg-slate-950/70 backdrop-blur-md flex items-center justify-center p-3 sm:p-5">
          <div className="bg-white dark:bg-slate-900 border border-[#03594e]/30 rounded-3xl w-full max-w-2xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden animate-fade-in text-slate-900 dark:text-white">

            {/* Modal Header */}
            <div className="p-4 sm:p-5 bg-[#03594e] text-white flex items-center justify-between shrink-0 shadow-md">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-white/10 border border-[#F8C62F]/40 flex items-center justify-center text-[#F8C62F] shadow-sm shrink-0">
                  <Bot className="w-5 h-5 text-[#F8C62F] animate-pulse" />
                </div>
                <div>
                  <h3 className="font-black text-white text-base sm:text-lg flex items-center gap-2">
                    Tuteur Pédagogique IA
                    <span className="text-[10px] px-2.5 py-0.5 rounded-full bg-[#F8C62F] text-[#1B1D21] font-black uppercase tracking-wider shadow-xs">
                      🟢 En direct
                    </span>
                  </h3>
                  <p className="text-xs text-teal-100 font-medium">
                    Explications & Q/R en direct sur <strong className="text-[#F8C62F]">{chatQuestion.question_number || 'la question'}</strong>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => { setChatModalOpen(false); setShowArabicKeyboard(false); }}
                className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Question Context Banner */}
            <div className="px-5 py-3 bg-slate-100 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-xs flex flex-wrap items-center justify-between gap-2 shrink-0">
              <div className="text-slate-800 dark:text-slate-200 font-bold truncate max-w-full" dir="auto">
                <span className="text-[#03594e] dark:text-[#F8C62F] font-black mr-1">{chatQuestion.question_number}:</span>
                {chatQuestion.question_text?.slice(0, 65)}...
              </div>
              <div className="flex items-center gap-2 text-[11px] shrink-0">
                <span className="px-2.5 py-1 rounded-xl bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 shadow-xs font-bold">
                  Votre choix: <strong className="text-amber-600 dark:text-amber-400">{chatAttempt?.choice || 'Aucun'}</strong>
                </span>
                <span className="px-2.5 py-1 rounded-xl bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border border-emerald-500/30 shadow-xs font-bold">
                  Bonne réponse: <strong className="text-emerald-600 dark:text-emerald-400">{chatQuestion.correct_option}</strong>
                </span>
              </div>
            </div>

            {/* Chat Messages Feed */}
            <div className="flex-1 p-4 sm:p-5 overflow-y-auto space-y-4 text-xs sm:text-sm font-sans bg-slate-50/60 dark:bg-slate-900/60">
              {chatMessages.map((msg, idx) => (
                <div
                  key={idx}
                  className={`flex gap-3 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  {msg.role === 'assistant' && (
                    <div className="w-8 h-8 rounded-xl bg-[#03594e] text-[#F8C62F] flex items-center justify-center shrink-0 mt-1 shadow-md">
                      <Bot className="w-4 h-4 text-[#F8C62F]" />
                    </div>
                  )}
                  <div
                    dir="auto"
                    className={`p-4 rounded-2xl max-w-[85%] leading-relaxed bidi-plaintext ${msg.role === 'user'
                      ? 'bg-[#03594e] text-white rounded-tr-none shadow-md font-medium text-right'
                      : 'bg-white dark:bg-slate-800/90 text-slate-800 dark:text-slate-100 border border-slate-200/80 dark:border-slate-700/80 rounded-tl-none shadow-sm'
                      }`}
                  >
                    {msg.role === 'assistant' ? (
                      <MarkdownViewer content={msg.content} />
                    ) : (
                      <span>{msg.content}</span>
                    )}
                  </div>
                </div>
              ))}

              {chatLoading && (
                <div className="flex items-center gap-3 text-[#03594e] dark:text-[#F8C62F] text-xs p-3.5 rounded-2xl bg-white dark:bg-slate-800 border border-[#03594e]/30 w-fit shadow-md animate-pulse font-bold">
                  <RefreshCw className="w-4 h-4 animate-spin text-[#03594e] dark:text-[#F8C62F]" />
                  <span>L'Assistant IA analyse la question et rédige la réponse...</span>
                </div>
              )}
            </div>

            {/* Quick Suggestion Chips */}
            <div className="px-4 py-2.5 bg-slate-100 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2 overflow-x-auto no-scrollbar shrink-0">
              <span className="text-[10px] text-slate-500 dark:text-slate-400 font-black uppercase tracking-wider shrink-0">Suggestions:</span>
              <button
                type="button"
                onClick={() => handleSendChatMessage("Pourquoi ma réponse est-elle fausse ?")}
                disabled={chatLoading}
                className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 hover:bg-[#03594e] hover:text-white dark:hover:bg-[#03594e] text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-[11px] font-bold transition-all shrink-0 whitespace-nowrap shadow-xs cursor-pointer"
              >
                💡 Pourquoi ma réponse est fausse ?
              </button>
              <button
                type="button"
                onClick={() => handleSendChatMessage("Donne-moi un exemple concret pour mieux comprendre.")}
                disabled={chatLoading}
                className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 hover:bg-[#03594e] hover:text-white dark:hover:bg-[#03594e] text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-[11px] font-bold transition-all shrink-0 whitespace-nowrap shadow-xs cursor-pointer"
              >
                🔍 Exemple concret
              </button>
              <button
                type="button"
                onClick={() => handleSendChatMessage("Quelle est l'astuce pour résoudre ce type de question le jour J ?")}
                disabled={chatLoading}
                className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 hover:bg-[#03594e] hover:text-white dark:hover:bg-[#03594e] text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-[11px] font-bold transition-all shrink-0 whitespace-nowrap shadow-xs cursor-pointer"
              >
                ⚡ Astuce du concours
              </button>
            </div>

            {/* Virtual Arabic Keyboard Floating Popover Modal */}
            {showArabicKeyboard && (
              <div className="absolute bottom-20 right-4 left-4 sm:left-auto z-50 flex justify-end animate-fade-in drop-shadow-2xl">
                <ArabicKeyboard
                  onKeyPress={(char) => setChatInput(prev => prev + char)}
                  onBackspace={() => setChatInput(prev => prev.slice(0, -1))}
                  onClear={() => setChatInput('')}
                  onClose={() => setShowArabicKeyboard(false)}
                />
              </div>
            )}

            {/* Chat Input Bar */}
            <div className="p-4 bg-slate-50 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 shrink-0">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSendChatMessage();
                }}
                className="flex items-center gap-2"
              >
                <button
                  type="button"
                  onClick={() => setShowArabicKeyboard(!showArabicKeyboard)}
                  className={`px-3 py-3 rounded-xl border flex items-center gap-1.5 font-extrabold text-xs cursor-pointer transition-all shrink-0 ${showArabicKeyboard
                    ? 'bg-[#F8C62F] text-[#1B1D21] border-[#F8C62F] shadow-md scale-105'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-[#03594e]'
                    }`}
                  title="Ouvrir la لوحة المفاتيح العربية"
                >
                  <Keyboard className="w-4 h-4 text-[#03594e] dark:text-[#F8C62F]" />
                  <span className="hidden sm:inline font-arabic">لوحة المفاتيح</span>
                </button>

                <input
                  type="text"
                  dir="auto"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Posez votre question / اكتب سؤالك هنا..."
                  className="flex-1 px-4 py-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white placeholder-slate-400 text-xs sm:text-sm font-medium focus:border-[#03594e] focus:ring-2 focus:ring-[#03594e]/20 focus:outline-none transition-all bidi-plaintext"
                />

                <button
                  type="submit"
                  disabled={!chatInput.trim() || chatLoading}
                  className="px-5 py-3 rounded-xl bg-[#03594e] hover:bg-[#02453d] text-white font-extrabold text-xs shadow-md disabled:opacity-50 flex items-center justify-center transition-all cursor-pointer shrink-0"
                >
                  <Send className="w-4 h-4 text-[#F8C62F]" />
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Interactive Course Revision Modal (Mode Entraînement) */}
      {courseModalOpen && currentQ && (
        <div className="fixed inset-0 z-[10000] flex items-center justify-center p-3 sm:p-6 bg-slate-950/80 backdrop-blur-md animate-fade-in">
          <div className="bg-white dark:bg-slate-950 w-full max-w-4xl max-h-[90vh] rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden">
            {/* Modal Header */}
            <div className="p-4 sm:p-5 bg-[#03594e] text-white flex items-center justify-between shrink-0 shadow-md gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="p-2.5 rounded-2xl bg-white/10 text-[#F8C62F] border border-white/20 shadow-xs shrink-0">
                  <BookOpen className="w-5 h-5 animate-pulse" />
                </div>
                <div className="truncate">
                  <span className="text-[10px] font-bold text-teal-100 uppercase tracking-wider block truncate">
                    {currentQ.domain_name} • {currentQ.subdomain_name}
                  </span>
                  <h3 className="text-sm sm:text-base font-black text-white leading-tight truncate">
                    {resolveQuestionCourse(currentQ).title || currentQ.course_title || currentQ.subdomain_name}
                  </h3>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {/* Language Switcher Pill: ONLY for Sciences de l'Éducation */}
                {Boolean(currentQ?.domain_code === 'SCIENCES_EDU' || currentQ?.subdomain_code?.startsWith('EDU_')) && (
                  <div className="flex items-center gap-1 bg-black/20 p-1 rounded-xl border border-white/10">
                    <button
                      type="button"
                      onClick={() => setCourseModalLang('fr')}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold transition-all cursor-pointer ${courseModalLang === 'fr' ? 'bg-[#F8C62F] text-[#1B1D21] shadow-xs' : 'text-white/80 hover:text-white'
                        }`}
                    >
                      🇫🇷 FR
                    </button>
                    <button
                      type="button"
                      onClick={() => setCourseModalLang('ar')}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold transition-all cursor-pointer ${courseModalLang === 'ar' ? 'bg-[#F8C62F] text-[#1B1D21] shadow-xs' : 'text-white/80 hover:text-white'
                        }`}
                    >
                      🇲🇦 AR
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => setCourseModalOpen(false)}
                  className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
                  title="Fermer et revenir à la question"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Modal Tabs Header */}
            <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 flex items-center gap-2 overflow-x-auto shrink-0 no-scrollbar text-xs" dir={courseModalLang === 'ar' ? 'rtl' : 'ltr'}>
              <button
                type="button"
                onClick={() => setCourseModalTab('content')}
                className={`px-3.5 py-1.5 rounded-xl font-bold transition-all cursor-pointer ${courseModalTab === 'content'
                  ? 'bg-[#03594e] text-white shadow-sm'
                  : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                  }`}
              >
                {courseModalLang === 'ar' ? "📖 بطاقة الدرس والمراجعة" : "📖 Fiche de Révision"}
              </button>

              {currentQ.course_examples && (
                <button
                  type="button"
                  onClick={() => setCourseModalTab('examples')}
                  className={`px-3.5 py-1.5 rounded-xl font-bold transition-all cursor-pointer ${courseModalTab === 'examples'
                    ? 'bg-[#03594e] text-white shadow-sm'
                    : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                    }`}
                >
                  {courseModalLang === 'ar' ? "🧪 تطبيقات وأمثلة" : "🧪 Pratique & Exemples"}
                </button>
              )}

              {currentQ.course_astuces && (
                <button
                  type="button"
                  onClick={() => setCourseModalTab('astuces')}
                  className={`px-3.5 py-1.5 rounded-xl font-bold transition-all cursor-pointer ${courseModalTab === 'astuces'
                    ? 'bg-[#03594e] text-white shadow-sm'
                    : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                    }`}
                >
                  {courseModalLang === 'ar' ? "⚡ قواعد ذهبية للمباراة" : "⚡ Astuces Concours"}
                </button>
              )}

              {currentQ.course_video_url && (
                <button
                  type="button"
                  onClick={() => setCourseModalTab('video')}
                  className={`px-3.5 py-1.5 rounded-xl font-bold transition-all cursor-pointer ${courseModalTab === 'video'
                    ? 'bg-[#03594e] text-white shadow-sm'
                    : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                    }`}
                >
                  {courseModalLang === 'ar' ? "🎥 فيديو" : "🎥 Vidéo"}
                </button>
              )}
            </div>

            {/* Modal Body Content */}
            <div ref={modalContentRef} className="flex-1 p-5 sm:p-6 overflow-y-auto space-y-4 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100">
              {courseModalTab === 'content' && (() => {
                const assocCourse = resolveQuestionCourse(currentQ);
                const displayContent = (assocCourse && assocCourse.content)
                  ? assocCourse.content
                  : (currentQ.course_content_fr || currentQ.course_content || currentQ.explanation || "Contenu du cours...");
                return (
                  <div
                    dir="ltr"
                    className="prose dark:prose-invert max-w-none text-left"
                  >
                    <MarkdownViewer
                      content={displayContent}
                      highlights={currentHighlights}
                    />
                  </div>
                );
              })()}

              {courseModalTab === 'examples' && (
                <div
                  dir={courseModalLang === 'ar' ? 'rtl' : 'ltr'}
                  className={`prose dark:prose-invert max-w-none ${courseModalLang === 'ar' ? 'text-right font-arabic' : 'text-left'}`}
                >
                  <MarkdownViewer content={currentQ.course_examples} highlights={currentHighlights} />
                </div>
              )}

              {courseModalTab === 'astuces' && (
                <div
                  dir={courseModalLang === 'ar' ? 'rtl' : 'ltr'}
                  className={`prose dark:prose-invert max-w-none ${courseModalLang === 'ar' ? 'text-right font-arabic' : 'text-left'}`}
                >
                  <MarkdownViewer content={currentQ.course_astuces} highlights={currentHighlights} />
                </div>
              )}

              {courseModalTab === 'video' && currentQ.course_video_url && (() => {
                const driveMatch = currentQ.course_video_url.match(/(?:drive\.google\.com|drive\.usercontent\.google\.com).*?(?:file\/d\/|id=)([a-zA-Z0-9_-]+)/);
                const driveId = driveMatch ? driveMatch[1] : null;
                const isDirect = currentQ.course_video_url.endsWith('.mp4') || currentQ.course_video_url.includes('/media/') || driveId;
                const videoSrc = driveId
                  ? `https://drive.usercontent.google.com/download?id=${driveId}&export=download&authuser=0`
                  : currentQ.course_video_url;
                return (
                  <div className="aspect-video w-full rounded-2xl overflow-hidden bg-slate-950 border border-slate-800">
                    {isDirect ? (
                      <video src={videoSrc} controls className="w-full h-full object-contain bg-black" />
                    ) : (
                      <iframe src={currentQ.course_video_url} className="w-full h-full border-0" allowFullScreen title="Vidéo" />
                    )}
                  </div>
                );
              })()}
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 flex items-center justify-between gap-3 shrink-0" dir={courseModalLang === 'ar' ? 'rtl' : 'ltr'}>
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                {courseModalLang === 'ar' ? "هل انتهيت من قراءة هذا الدرس؟" : "Vous avez terminé la lecture de ce cours ?"}
              </span>
              <button
                type="button"
                onClick={() => setCourseModalOpen(false)}
                className="px-5 py-2.5 rounded-xl bg-[#03594e] hover:bg-[#02453d] text-white font-extrabold text-xs shadow-md transition-all cursor-pointer flex items-center gap-2"
              >
                <CheckCircle2 className="w-4 h-4 text-[#F8C62F]" />
                <span>{courseModalLang === 'ar' ? "فهمت، العودة إلى السؤال" : "J'ai compris, revenir à la question"}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Highlight Toolbar (Modal Step: bottom-docked on mobile, floating on desktop) */}
      {highlightToolbar && courseModalOpen && (
        highlightToolbar.isMobile ? (
          <div
            className="fixed z-[99999] bottom-20 sm:bottom-8 left-1/2 -translate-x-1/2 pointer-events-auto select-none max-w-[calc(100vw-16px)] animate-in fade-in slide-in-from-bottom-3 duration-200"
            onMouseDown={(e) => e.preventDefault()}
            onTouchStart={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-1.5 p-2 rounded-2xl bg-slate-900/95 dark:bg-slate-950 border border-slate-700 shadow-2xl backdrop-blur-md">
              <span className="text-[10px] text-slate-400 font-bold px-1 shrink-0 flex items-center gap-1">
                <Highlighter className="w-3.5 h-3.5 text-amber-400" />
              </span>
              {HIGHLIGHT_COLORS.map(color => (
                <button
                  key={color.id}
                  type="button"
                  title={`Surligner en ${color.label}`}
                  onMouseDown={(e) => e.preventDefault()}
                  onTouchStart={(e) => e.stopPropagation()}
                  onTouchEnd={(e) => { e.preventDefault(); e.stopPropagation(); applyHighlight(color.id); }}
                  onClick={() => applyHighlight(color.id)}
                  className="w-7 h-7 rounded-full border-2 border-white/20 active:scale-95 transition-transform shadow-sm cursor-pointer"
                  style={{ backgroundColor: color.bg }}
                />
              ))}
              {/* Eraser button */}
              <div className="w-px h-5 bg-slate-700 mx-0.5" />
              <button
                type="button"
                title="Sans couleur (Effacer)"
                onMouseDown={(e) => e.preventDefault()}
                onTouchStart={(e) => e.stopPropagation()}
                onTouchEnd={(e) => { e.preventDefault(); e.stopPropagation(); removeHighlightForText(); }}
                onClick={() => removeHighlightForText()}
                className="px-2 py-1.5 rounded-xl bg-slate-800 active:bg-red-500 text-slate-200 text-[10px] font-bold transition-all flex items-center gap-1 cursor-pointer border border-slate-700"
              >
                <Eraser className="w-3.5 h-3.5 text-amber-400" />
                <span>Effacer</span>
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onTouchStart={(e) => e.stopPropagation()}
                onTouchEnd={(e) => { e.preventDefault(); e.stopPropagation(); setHighlightToolbar(null); }}
                onClick={() => setHighlightToolbar(null)}
                className="ml-0.5 text-slate-400 hover:text-white p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        ) : (
          <div
            className="fixed z-[10000] transform -translate-x-1/2 -translate-y-full pointer-events-auto select-none"
            style={{ left: highlightToolbar.x, top: highlightToolbar.y }}
            onMouseDown={(e) => e.preventDefault()}
          >
            <div className="flex items-center gap-1.5 p-1.5 rounded-2xl bg-slate-900/95 dark:bg-slate-950 border border-slate-700 shadow-2xl backdrop-blur-md">
              <span className="text-[10px] text-slate-400 font-bold px-1.5 shrink-0 flex items-center gap-1">
                <Highlighter className="w-3 h-3 text-amber-400" /> Surligner
              </span>
              {HIGHLIGHT_COLORS.map(color => (
                <button
                  key={color.id}
                  type="button"
                  title={`Surligner en ${color.label}`}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => applyHighlight(color.id)}
                  className="w-6 h-6 rounded-full border-2 border-white/20 hover:scale-125 transition-transform shadow-sm cursor-pointer"
                  style={{ backgroundColor: color.bg }}
                />
              ))}
              {/* Eraser button: Sans couleur */}
              <div className="w-px h-4 bg-slate-700 mx-0.5" />
              <button
                type="button"
                title="Sans couleur (Effacer le surlignage)"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => removeHighlightForText()}
                className="px-2 py-1 rounded-xl bg-slate-800 hover:bg-red-500/80 text-slate-200 hover:text-white text-[10px] font-bold transition-all flex items-center gap-1 cursor-pointer border border-slate-700"
              >
                <Eraser className="w-3 h-3 text-amber-400" />
                <span>Sans couleur</span>
              </button>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => setHighlightToolbar(null)}
                className="ml-0.5 text-slate-500 hover:text-white transition-colors p-1"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            {/* Arrow pointing down */}
            <div className="flex justify-center">
              <div className="w-2 h-2 bg-slate-900/95 border-r border-b border-slate-700 rotate-45 -mt-1" />
            </div>
          </div>
        )
      )}

      <ReferenceTextModal
        isOpen={showTextModal}
        onClose={() => setShowTextModal(false)}
        question={currentQ}
      />

      {toast && (
        <div className="fixed bottom-6 right-6 z-[9999] px-6 py-4 rounded-2xl bg-slate-900/95 dark:bg-slate-950/95 border border-emerald-500/30 text-emerald-400 text-sm font-semibold shadow-2xl flex items-center gap-2 animate-bounce">
          <CheckCircle2 className="w-5 h-5" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
};

const roundPercentage = (score, total) => {
  return total > 0 ? Math.round((score / total) * 100) : 0;
};

export default Exams;

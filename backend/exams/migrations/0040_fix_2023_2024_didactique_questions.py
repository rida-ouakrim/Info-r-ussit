# Generated manually to restore corrupted 2023 Didactique questions (overwritten by 0023)
# and restore/reclassify missing 2023 & 2024 Didactique questions (Q1-Q60).

from django.db import migrations


RESTORE_2023_TEXTS = {
    'Q8': "Lorsque le professeur interprète un comportement banal de l'élève comme la manifestation d'un savoir, il s'agit de l'effet:",
    'Q9': "Quel est l'objectif principal de l'évaluation formative dans l'enseignement de l'informatique ?",
    'Q13': "\"L'élève doit être capable d'utiliser un moteur de recherche pour effectuer une recherche documentaire sur le Web \". Cet énoncé exprime:",
    'Q18': "La pensée informatique ou computationnelle fait référence à :",
    'Q25': "Comment l'enseignant doit-il se comporter face à cette situation ?",
}

RECLASSIFY_TO_DIDACTIQUE = [
    # (exam_year, question_number, subdomain_id)
    (2023, 'Q37', 'DID_APPROCHES'),
    (2023, 'Q55', 'DID_APPROCHES'),
    (2023, 'Q56', 'DID_APPROCHES'),
    (2024, 'Q4', 'DID_CONCEPTS'),
    (2024, 'Q6', 'DID_CONCEPTS'),
    (2024, 'Q37', 'DID_APPROCHES'),
    (2024, 'Q38', 'DID_APPROCHES'),
    (2024, 'Q39', 'DID_APPROCHES'),
]

MISSING_QUESTIONS = [
    {
        'exam_year': 2023,
        'question_number': 'Q10',
        'question_text': "En algorithmique, après l'explication de la notion d'une variable et sa syntaxe de déclaration, des élèves n'ont pas pu réaliser l'exercice d'application destiné à cette partie. Comment l'enseignant doit-il se comporter?",
        'option_a': "Refaire le cours à zéro pour toute la classe",
        'option_b': "Refaire le cours à zéro pour les élèves qui n'ont pas réussi l'exercice",
        'option_c': "Proposer une activité de remédiation",
        'option_d': "Ignorer le problème et prévoir une explication dans les séances à venir",
        'option_e': None,
        'correct_option': 'C',
        'explanation': "Face à des difficultés d'apprentissage identifiées, la démarche pédagogique la plus appropriée est la remédiation. Il s'agit de proposer des activités ciblées pour aider les élèves à surmonter leurs lacunes spécifiques, sans nécessairement reprendre tout le cours depuis le début pour l'ensemble de la classe.",
        'astuce': "Les difficultés appellent la remédiation ciblée, pas la reprise générale.",
        'subdomain_id': 'DID_APPROCHES',
        'course_id': 24,
    },
    {
        'exam_year': 2023,
        'question_number': 'Q40',
        'question_text': "La PPO se concentre sur :",
        'option_a': "Les processus mentaux internes de l'apprentissage",
        'option_b': "Les besoins individuels de l'élève et son environnement social",
        'option_c': "L'atteinte de compétences disciplinaires et transversales",
        'option_d': "L'atteinte de résultats concrets et mesurables",
        'option_e': None,
        'correct_option': 'D',
        'explanation': "La Pédagogie Par Objectifs (PPO) est fondamentalement axée sur l'obtention de résultats d'apprentissage qui sont clairement définis, observables et mesurables. Elle cherche à s'assurer que l'apprenant a acquis des savoirs ou savoir-faire spécifiques, dont la maîtrise peut être évaluée de manière objective.",
        'astuce': "PPO = Preuves d'Objectifs. On veut voir des résultats clairs et quantifiables.",
        'subdomain_id': 'DID_APPROCHES',
        'course_id': 24,
    },
    {
        'exam_year': 2023,
        'question_number': 'Q47',
        'question_text': "Pourquoi l'interaction entre pairs est-elle importante dans les méthodes actives ?",
        'option_a': "Les élèves peuvent se fixer d'autres objectifs et en profitent pour se distraire",
        'option_b': "L'interaction entre pairs réduit le rôle de l'enseignant et renforce l'apprentissage individualisé",
        'option_c': "Les élèves développent d'autres compétences transversales",
        'option_d': "Ce modèle renforce la dépendance à l'égard des autres",
        'option_e': None,
        'correct_option': 'C',
        'explanation': "Dans les méthodes actives, l'interaction entre pairs est fondamentale car elle favorise le développement de compétences transversales essentielles telles que la communication, la collaboration, la pensée critique et la résolution de problèmes.",
        'astuce': "Pensez aux 4C: Communication, Collaboration, Créativité, Pensée Critique.",
        'subdomain_id': 'DID_APPROCHES',
        'course_id': 25,
    },
    {
        'exam_year': 2024,
        'question_number': 'Q43',
        'question_text': "Dans quelle démarche les apprenants préparent-ils le cours à domicile pour des activités interactives en classe ?",
        'option_a': "Apprentissage par problème",
        'option_b': "Classe hybride",
        'option_c': "Classe inversée",
        'option_d': "Apprentissage par la découverte",
        'option_e': None,
        'correct_option': 'C',
        'explanation': "La classe inversée est une approche pédagogique où l'enseignement direct est déplacé de l'espace d'apprentissage collectif (la classe) vers l'espace d'apprentissage individuel (à la maison). Les élèves étudient les contenus théoriques chez eux et utilisent le temps en classe pour des activités pratiques et collaboratives.",
        'astuce': "Pensez \"inversé\" : la leçon à la maison, les devoirs en classe !",
        'subdomain_id': 'DID_APPROCHES',
        'course_id': 25,
    },
    {
        'exam_year': 2024,
        'question_number': 'Q44',
        'question_text': "Pour introduire la notion de réseau informatique, un professeur a utilisé une image d'un réseau routier. La démarche adoptée par le professeur est :",
        'option_a': "Dialectique",
        'option_b': "Déductive",
        'option_c': "Inductive",
        'option_d': "Analogique",
        'option_e': None,
        'correct_option': 'D',
        'explanation': "La démarche analogique consiste à expliquer un concept nouveau ou complexe en le comparant à un concept déjà connu et similaire. Le réseau routier sert d'analogie pour faciliter la compréhension du fonctionnement d'un réseau informatique.",
        'astuce': "L'analogie, c'est expliquer l'inconnu par le connu, en trouvant des ressemblances.",
        'subdomain_id': 'DID_CONCEPTS',
        'course_id': 19,
    },
    {
        'exam_year': 2024,
        'question_number': 'Q45',
        'question_text': "La pédagogie différenciée consiste à :",
        'option_a': "Séparer les apprenants par niveau social",
        'option_b': "Séparer les élèves par genre",
        'option_c': "Tenir compte de l'hétérogénéité des profils d'élèves",
        'option_d': "Tenir compte de la complexité du contenu à enseigner",
        'option_e': None,
        'correct_option': 'C',
        'explanation': "La pédagogie différenciée est une approche qui vise à adapter l'enseignement aux besoins spécifiques de chaque élève, en reconnaissant et en prenant en compte la diversité de leurs profils (rythmes d'apprentissage, styles cognitifs, intérêts, acquis, etc.).",
        'astuce': "Différencier, c'est s'adapter à la diversité des élèves pour que chacun réussisse.",
        'subdomain_id': 'DID_APPROCHES',
        'course_id': 24,
    },
    {
        'exam_year': 2024,
        'question_number': 'Q46',
        'question_text': "La démarche d'investigation :",
        'option_a': "Encourage les élèves à résoudre des problèmes de manière autonome",
        'option_b': "Favorise l'apprentissage par la répétition et la mémorisation",
        'option_c': "Impose aux élèves une méthode unique pour résoudre les problèmes",
        'option_d': "Permet aux élèves de choisir librement les sujets d'apprentissage",
        'option_e': None,
        'correct_option': 'A',
        'explanation': "La démarche d'investigation est une méthode pédagogique centrée sur l'élève, où celui-ci est amené à formuler des questions, émettre des hypothèses, expérimenter, analyser des résultats et tirer des conclusions pour résoudre un problème.",
        'astuce': "L'investigation, c'est chercher et découvrir par soi-même, comme un scientifique.",
        'subdomain_id': 'DID_APPROCHES',
        'course_id': 25,
    },
    {
        'exam_year': 2024,
        'question_number': 'Q47',
        'question_text': "L'approche par compétence (APC) vise à :",
        'option_a': "Développer des compétences essentielles pour la vie",
        'option_b': "Développer des compétences relatives à la matière enseignée",
        'option_c': "Unifier le processus d'apprentissage et ignorer les besoins individuels",
        'option_d': "Développer les compétences relatives à la mémorisation et à la répétition",
        'option_e': None,
        'correct_option': 'A',
        'explanation': "L'approche par compétences (APC) vise à développer chez les apprenants un ensemble de savoirs, savoir-faire et savoir-être mobilisables dans des situations complexes et variées, tant scolaires que de la vie quotidienne ou professionnelle.",
        'astuce': "L'APC, c'est apprendre à faire et à être, pas seulement à savoir.",
        'subdomain_id': 'DID_APPROCHES',
        'course_id': 24,
    },
]


def fix_didactique_2023_2024(apps, schema_editor):
    Question = apps.get_model('exams', 'Question')
    Course = apps.get_model('syllabus', 'Course')
    ExamSession = apps.get_model('exams', 'ExamSession')

    # 1. Restore 2023 Didactique question_texts overwritten by migration 0023
    for q_num, text in RESTORE_2023_TEXTS.items():
        Question.objects.filter(
            exam_year=2023,
            domain_id='DIDACTIQUE',
            question_number=q_num,
        ).update(question_text=text)

    # Clear erroneously attached SQL reference_text on 2023 Didactique Q27-Q30
    Question.objects.filter(
        exam_year=2023,
        domain_id='DIDACTIQUE',
        question_number__in=['Q27', 'Q28', 'Q29', 'Q30'],
    ).update(reference_text=None)

    # 2. Reclassify Q1-Q60 questions wrongly placed under SCIENCES_EDU back to DIDACTIQUE
    for year, q_num, sub_id in RECLASSIFY_TO_DIDACTIQUE:
        if not Question.objects.filter(exam_year=year, domain_id='DIDACTIQUE', question_number=q_num).exists():
            Question.objects.filter(
                exam_year=year,
                domain_id='SCIENCES_EDU',
                question_number=q_num,
            ).update(domain_id='DIDACTIQUE', subdomain_id=sub_id)

    # 3. Insert missing questions if not already present under DIDACTIQUE
    for q_data in MISSING_QUESTIONS:
        if not Question.objects.filter(
            exam_year=q_data['exam_year'],
            domain_id='DIDACTIQUE',
            question_number=q_data['question_number'],
        ).exists():
            course_obj = Course.objects.filter(id=q_data['course_id']).first()
            if not course_obj or course_obj.subdomain_id != q_data['subdomain_id']:
                course_obj = Course.objects.filter(subdomain_id=q_data['subdomain_id']).first()
            Question.objects.create(
                source_type='past_exam',
                exam_year=q_data['exam_year'],
                question_number=q_data['question_number'],
                question_text=q_data['question_text'],
                option_a=q_data['option_a'],
                option_b=q_data['option_b'],
                option_c=q_data['option_c'],
                option_d=q_data['option_d'],
                option_e=q_data['option_e'],
                correct_option=q_data['correct_option'],
                explanation=q_data['explanation'],
                astuce=q_data['astuce'],
                domain_id='DIDACTIQUE',
                subdomain_id=q_data['subdomain_id'],
                course_id=course_obj.id if course_obj else None,
            )

    # 4. Reset unsubmitted 2023 & 2024 sessions so users get the updated question sets
    ExamSession.objects.filter(exam_year__in=[2023, 2024], exam_submitted=False).delete()


def reverse_fix(apps, schema_editor):
    pass


class Migration(migrations.Migration):

    dependencies = [
        ('exams', '0039_fix_2025_sciences_edu_q68_erikson_identite'),
    ]

    operations = [
        migrations.RunPython(fix_didactique_2023_2024, reverse_code=reverse_fix),
    ]

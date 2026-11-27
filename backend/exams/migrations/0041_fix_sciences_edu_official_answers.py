# Generated manually to align Sciences de l'Education answers with official MEN/CRMEF references

from django.db import migrations


def fix_sciences_edu_answers(apps, schema_editor):
    Question = apps.get_model('exams', 'Question')

    # 1. 2025 Q94: Alfred Binet's intelligence test measures general cognitive intelligence
    # (NOT emotional, social, natural, or creative intelligence -> Option E: all choices false)
    Question.objects.filter(
        exam_year=2025,
        domain_id='SCIENCES_EDU',
        question_number='Q94',
        question_text__icontains='Binet',
    ).update(
        option_e='جميع الاختيارات المقترحة خاطئة (لا شيء مما سبق)',
        correct_option='E',
        explanation=(
            "الإجابة الصحيحة: E) جميع الاختيارات المقترحة خاطئة\n\n"
            "الشرح:\n"
            "يُعد مقياس ألفريد بينيه (Alfred Binet) وتيودور سيمون أول اختبار علمي لقياس "
            "**الذكاء العام / القدرات العقلية المعرفية** (العمر العقلي مقارنة بالعمر الزمني)، "
            "وليس الذكاء العاطفي أو الاجتماعي أو الطبيعي أو الإبداعي."
        ),
        astuce="اختبار بينيه-سيمون يقيس الذكاء العام (العمر العقلي)، وليس الذكاءات المتعددة أو الإبداع."
    )

    # 2. 2023 Q118: Subtracting a larger number from a smaller number (negative numbers)
    # requires formal operational thinking in Piaget's theory (Option B)
    Question.objects.filter(
        exam_year=2023,
        domain_id='SCIENCES_EDU',
        question_number='Q118',
        question_text__icontains='يطرح عدداً كبيراً من عددٍ صغير',
    ).update(
        correct_option='B',
        explanation=(
            "الإجابة الصحيحة: B) نهاية مرحلة العمليات الصورية\n\n"
            "الشرح:\n"
            "حسب جان بياجيه، في مرحلة العمليات الملموسة يظل تفكير الطفل مرتبطاً بالواقع المحسوس "
            "(لا يمكن طرح 5 تفاحات من 3 تفاحات). أما التعامل مع الأعداد السالبة والمجردة "
            "وطرح عدد كبير من عدد صغير فيتطلب الانتقال إلى التفكير الرياضي المجرد في **مرحلة العمليات الصورية**."
        ),
        astuce="الأعداد السالبة والمفاهيم الرياضية المجردة تنتمي إلى مرحلة العمليات الصورية."
    )

    # 3. 2023 Q69: Philippe Meirieu's antinomy in education ("رهانات المجتمع ورهانات الفرد" -> B)
    Question.objects.filter(
        exam_year=2023,
        domain_id='SCIENCES_EDU',
        question_number='Q69',
        question_text__icontains='فيليب ميريو',
    ).update(correct_option='B')


def reverse_fix(apps, schema_editor):
    pass


class Migration(migrations.Migration):

    dependencies = [
        ('exams', '0040_fix_2023_2024_didactique_questions'),
    ]

    operations = [
        migrations.RunPython(fix_sciences_edu_answers, reverse_code=reverse_fix),
    ]

import React from 'react';
import {
  X,
  BookOpen,
  HelpCircle,
  Flame,
  Swords,
  Clock,
  Sparkles,
  Volume2,
  CheckCircle2,
  Eye,
} from 'lucide-react';
import { soundManager } from '../utils/audio';

interface RulesModalProps {
  onClose: () => void;
}

export const RulesModal: React.FC<RulesModalProps> = ({ onClose }) => {
  return (
    <div className="modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 backdrop-blur-md overflow-y-auto">
      <div className="modal-panel relative w-full max-w-2xl bg-slate-900 border border-slate-700/80 rounded-3xl shadow-2xl shadow-black/80 overflow-hidden my-auto flex flex-col animate-in fade-in zoom-in-95 duration-200">
        
        {/* Modal Header */}
        <div className="p-4 sm:p-5 bg-gradient-to-r from-amber-600 via-amber-700 to-yellow-700 border-b border-amber-400/20 text-slate-950 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-slate-950/20 border border-slate-950/30 flex items-center justify-center">
              <BookOpen className="w-5 h-5 text-slate-950" />
            </div>
            <h3 className="text-base sm:text-lg font-black text-slate-950">
              طريقة اللعب وقواعد «تَرَبَّعْ عِرَاقِي»
            </h3>
          </div>

          <button
            onClick={() => {
              soundManager.playClick();
              onClose();
            }}
            className="p-1.5 rounded-lg text-slate-950/70 hover:text-slate-950 hover:bg-black/10 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Scrollable Content */}
        <div className="min-h-0 flex-1 p-4 sm:p-6 overflow-y-auto space-y-4 text-xs sm:text-sm text-slate-300 leading-relaxed scrollbar-thin scrollbar-thumb-slate-700">
          
          {/* Rule 1 */}
          <div className="p-4 rounded-2xl bg-slate-950/80 border border-slate-800 space-y-1.5">
            <h4 className="font-black text-amber-400 flex items-center gap-2 text-sm">
              <Sparkles className="w-4 h-4" />
              <span>1. فكرة اللعبة والجلسة:</span>
            </h4>
            <p>
              «تَرَبَّعْ عِرَاقِي» لعبة مسابقات وتحديات جماعية تعتمد على لمة الأصدقاء والعائلة. تُلعب على هاتف واحد يُمرر أو يوضع في منتصف الجلسة أو يُعرض على شاشة التلفاز. يتنافس فيها من فريقين إلى 4 فرق على 6 فئات يتم اختيارها في بداية المباراة.
            </p>
          </div>

          {/* Rule 2 */}
          <div className="p-4 rounded-2xl bg-slate-950/80 border border-slate-800 space-y-1.5">
            <h4 className="font-black text-emerald-400 flex items-center gap-2 text-sm">
              <Eye className="w-4 h-4" />
              <span>2. صيغة السؤال المباشر وإظهار الإجابة:</span>
            </h4>
            <p>
              لا توجد اختيارات جاهزة في اللعبة! عند فتح بطاقة السؤال، يُقرأ نص السؤال على الفريق صاحب الدور ليجيب بنفسه ويثبت إجابته. بعد ذلك، يضغط مدير الجلسة على زر <strong>«إظهار الإجابة والحل الصحيح»</strong> ليظهر الجواب المعتمد والشرح التوثيقي، ثم يتم احتساب النقاط أو الخصم.
            </p>
          </div>

          {/* Rule 3 */}
          <div className="p-4 rounded-2xl bg-slate-950/80 border border-slate-800 space-y-1.5">
            <h4 className="font-black text-purple-400 flex items-center gap-2 text-sm">
              <Swords className="w-4 h-4" />
              <span>3. قاعدة «سرقة السؤال» (Steal):</span>
            </h4>
            <p>
              إذا أخطأ الفريق صاحب الدور أو انتهى وقته دون إجابة، يحق للفرق المنافسة التدخل وخطف السؤال! يمنح مدير الجلسة النقاط للفريق الأسرع في الإجابة عبر زر <strong>«سرقة السؤال للمنافس»</strong>.
            </p>
          </div>

          {/* Rule 4 */}
          <div className="p-4 rounded-2xl bg-slate-950/80 border border-slate-800 space-y-1.5">
            <h4 className="font-black text-rose-400 flex items-center gap-2 text-sm">
              <Flame className="w-4 h-4" />
              <span>4. دبل أو خسارة (مضاعفة النقاط):</span>
            </h4>
            <p>
              يمكن للفريق تفعيل خيار <strong>«دبل النقاط»</strong> قبل اختيار السؤال. في حال الإجابة الصحيحة يحصل الفريق على ضعف النقاط، أما في حال الإجابة الخاطئة فيتم خصم النقاط المضاعفة كاملة من رصيده!
            </p>
          </div>

          {/* Rule 5 */}
          <div className="p-4 rounded-2xl bg-slate-950/80 border border-slate-800 space-y-1.5">
            <h4 className="font-black text-fuchsia-400 flex items-center gap-2 text-sm">
              <Volume2 className="w-4 h-4" />
              <span>5. فئات الاستماع الصوتي (أغاني عراقية وقصائد حسينية):</span>
            </h4>
            <p>
              تحتوي اللعبة على فئات صوتية خاصة (أغاني عراقية، وقصائد حسينية). عند اختيار سؤال منها، يشتغل مقطع صوتي ممتد حتى 60 ثانية مع شريط تشغيل وإيقاف، ويكون المطلوب من الفريق حزر اسم الأغنية أو المطرب، أو اسم القصيدة الحسينية والرادود!
            </p>
          </div>

          {/* Rule 6 */}
          <div className="p-4 rounded-2xl bg-slate-950/80 border border-slate-800 space-y-1.5">
            <h4 className="font-black text-sky-400 flex items-center gap-2 text-sm">
              <Clock className="w-4 h-4" />
              <span>6. المؤقت والوقت المتاح:</span>
            </h4>
            <p>
              يمكن ضبط مؤقت السؤال بحسب الرغبة (15 أو 30 أو 45 أو 60 ثانية دقيقة كاملة، أو بدون مؤقت للمسابقات الهادئة).
            </p>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="p-4 bg-slate-950/90 border-t border-slate-800 flex justify-end shrink-0">
          <button
            onClick={() => {
              soundManager.playClick();
              onClose();
            }}
            className="px-6 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-sm transition"
          >
            فهمت القواعد، جاهزون للعب!
          </button>
        </div>
      </div>
    </div>
  );
};

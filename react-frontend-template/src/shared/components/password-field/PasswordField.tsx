import { Eye, EyeOff } from 'lucide-react';
import { useState } from 'react';
import { Input } from '../../ui';
import '../management/management.css';

export function PasswordField({
  id,
  label,
  value,
  onChange,
  creating = false,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  creating?: boolean;
}) {
  const [shown, setShown] = useState(false);
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <div className="field__control-wrap">
        <Input
          id={id}
          name="password"
          type={shown ? 'text' : 'password'}
          autoComplete={creating ? 'new-password' : 'current-password'}
          required
          value={value}
          placeholder={creating ? '请输入 8 位及以上初始密码' : '请输入密码'}
          onChange={(e) => onChange(e.target.value)}
        />
        <button
          type="button"
          className="input-icon-btn"
          aria-label={shown ? '隐藏密码' : '显示密码'}
          onClick={() => setShown(!shown)}
        >
          {shown ? <EyeOff size={15} /> : <Eye size={15} />}
        </button>
      </div>
    </div>
  );
}

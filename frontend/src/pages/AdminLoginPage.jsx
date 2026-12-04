import React from 'react'
import { useForm } from 'react-hook-form'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import toast from 'react-hot-toast'

const AdminLoginPage = () => {
  const navigate = useNavigate()
  const { login } = useAuth()
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm()

  const onSubmit = async (data) => {
    const result = await login(data)

    if (result.success) {
      toast.success('Giriş başarılı!')
      navigate('/admin/dashboard')
    } else {
      toast.error(result.error)
    }
  }

  return (
    <div className="container admin-page">
      <div className="admin-login-wrap">
        <h1 className="admin-header-title mb-2" style={{ fontSize: 'var(--text-2xl)' }}>
          Admin Girişi
        </h1>
        <p className="text-muted fs-sm mb-4">
          Yönetim paneline erişmek için hesabınızla oturum açın.
        </p>

        <form onSubmit={handleSubmit(onSubmit)} noValidate>
          <div className="mb-3">
            <label htmlFor="username" className="form-label-dark">
              Kullanıcı Adı
            </label>
            <input
              type="text"
              className="form-field-dark"
              id="username"
              placeholder="Kullanıcı adınızı giriniz"
              aria-invalid={errors.username ? 'true' : 'false'}
              {...register('username', {
                required: 'Kullanıcı adı gereklidir'
              })}
            />
            {errors.username && (
              <div className="field-error" role="alert">
                {errors.username.message}
              </div>
            )}
          </div>

          <div className="mb-4">
            <label htmlFor="password" className="form-label-dark">
              Şifre
            </label>
            <input
              type="password"
              className="form-field-dark"
              id="password"
              placeholder="Şifrenizi giriniz"
              aria-invalid={errors.password ? 'true' : 'false'}
              {...register('password', {
                required: 'Şifre gereklidir'
              })}
            />
            {errors.password && (
              <div className="field-error" role="alert">
                {errors.password.message}
              </div>
            )}
          </div>

          <div className="d-flex flex-column gap-2">
            <button type="submit" className="btn btn--primary w-100" disabled={isSubmitting}>
              <i className="fas fa-sign-in-alt" aria-hidden="true" />
              <span>Giriş Yap</span>
            </button>
            <Link to="/" className="btn btn--secondary w-100">
              <i className="fas fa-arrow-left" aria-hidden="true" />
              <span>Ana Sayfaya Dön</span>
            </Link>
          </div>
        </form>
      </div>
    </div>
  )
}

export default AdminLoginPage

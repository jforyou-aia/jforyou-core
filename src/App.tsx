import { BrowserRouter, Routes, Route } from 'react-router-dom'
import { HelloWorld } from '@/pages/HelloWorld'

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<HelloWorld />} />
      </Routes>
    </BrowserRouter>
  )
}

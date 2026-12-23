import { Box, Chip, IconButton, Typography } from '@mui/material';
import EditIcon from '@mui/icons-material/Edit';
import DeleteIcon from '@mui/icons-material/Delete';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import RestaurantIcon from '@mui/icons-material/Restaurant';
import MedicationIcon from '@mui/icons-material/Medication';
import { BristolGlyph } from './BristolGlyph';
import { BRISTOL_STYLE, MEAL_KIND_LABEL, URGENCY_LABEL } from '../utils/ibsStyle';
import type { Meal, Medication, Movement } from '../types/ibs.types';

interface ActionProps {
  onEdit?: () => void;
  onDelete?: () => void;
}

const flagSx = { border: '2px solid #c62828', bgcolor: '#fdecea', color: '#7f1d1d', fontWeight: 700, '& .MuiChip-icon': { color: '#c62828' } };

export function MovementItem({ movement, onEdit, onDelete }: { movement: Movement } & ActionProps) {
  const style = BRISTOL_STYLE[movement.bristol];
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, py: 1, borderBottom: '1px solid', borderColor: 'divider' }}>
      <BristolGlyph type={movement.bristol} width={48} />
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
          <Box sx={{ px: 1, borderRadius: 1, bgcolor: style.color, color: style.text, fontWeight: 800, fontSize: '0.8rem' }}>
            Type {movement.bristol}
          </Box>
          <Typography variant="body2" color="text.secondary">{movement.time ?? 'time not noted'}</Typography>
        </Box>
        <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap', mt: 0.5 }}>
          {movement.urgency > 0 && <Chip size="small" variant="outlined" label={URGENCY_LABEL[movement.urgency]} />}
          {movement.pain !== null && (
            <Chip
              size="small"
              variant="outlined"
              label={`Pain ${movement.pain}/10`}
              icon={movement.pain >= 7 ? <WarningAmberIcon /> : undefined}
              sx={movement.pain >= 7 ? flagSx : undefined}
            />
          )}
          {movement.blood && <Chip size="small" icon={<WarningAmberIcon />} label="Blood" sx={flagSx} />}
          {movement.mucus && <Chip size="small" icon={<WarningAmberIcon />} label="Mucus" sx={flagSx} />}
        </Box>
        {movement.notes && <Typography variant="caption" color="text.secondary">{movement.notes}</Typography>}
      </Box>
      {onEdit && <IconButton size="small" aria-label="Edit movement" onClick={onEdit}><EditIcon fontSize="small" /></IconButton>}
      {onDelete && <IconButton size="small" aria-label="Delete movement" onClick={onDelete}><DeleteIcon fontSize="small" /></IconButton>}
    </Box>
  );
}

export function MedicationItem({ medication, onEdit, onDelete }: { medication: Medication } & ActionProps) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, py: 1, borderBottom: '1px solid', borderColor: 'divider' }}>
      <Box sx={{ width: 48, display: 'flex', justifyContent: 'center', color: 'text.secondary' }}>
        <MedicationIcon />
      </Box>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <Typography variant="body2" fontWeight={700}>{medication.name}</Typography>
          {medication.dose && <Typography variant="body2">{medication.dose}</Typography>}
          <Typography variant="body2" color="text.secondary">{medication.time ?? 'time not noted'}</Typography>
        </Box>
        {medication.notes && <Typography variant="body2" color="text.secondary">{medication.notes}</Typography>}
      </Box>
      {onEdit && <IconButton size="small" aria-label="Edit medication" onClick={onEdit}><EditIcon fontSize="small" /></IconButton>}
      {onDelete && <IconButton size="small" aria-label="Delete medication" onClick={onDelete}><DeleteIcon fontSize="small" /></IconButton>}
    </Box>
  );
}

export function MealItem({ meal, onEdit, onDelete }: { meal: Meal } & ActionProps) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, py: 1, borderBottom: '1px solid', borderColor: 'divider' }}>
      <Box sx={{ width: 48, display: 'flex', justifyContent: 'center', color: 'text.secondary' }}>
        <RestaurantIcon />
      </Box>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <Typography variant="body2" fontWeight={700}>{MEAL_KIND_LABEL[meal.kind]}</Typography>
          <Typography variant="body2" color="text.secondary">{meal.time ?? 'time not noted'}</Typography>
        </Box>
        {meal.description && <Typography variant="body2">{meal.description}</Typography>}
        {meal.triggers.length > 0 && (
          <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap', mt: 0.5 }}>
            {meal.triggers.map((t) => (
              <Chip key={t.id} size="small" variant="outlined" label={t.name} />
            ))}
          </Box>
        )}
      </Box>
      {onEdit && <IconButton size="small" aria-label="Edit meal" onClick={onEdit}><EditIcon fontSize="small" /></IconButton>}
      {onDelete && <IconButton size="small" aria-label="Delete meal" onClick={onDelete}><DeleteIcon fontSize="small" /></IconButton>}
    </Box>
  );
}
